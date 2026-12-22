import type { Department } from 'maestro-shared/referential/Department';
import type { Region } from 'maestro-shared/referential/Region';
import {
  getAnalytes,
  isComplex
} from 'maestro-shared/referential/Residue/SSD2Hierarchy';
import type { SSD2Id } from 'maestro-shared/referential/Residue/SSD2Id';
import { SSD2Referential } from 'maestro-shared/referential/Residue/SSD2Referential';
import type { PartialAnalysis } from 'maestro-shared/schema/Analysis/Analysis';
import { LmrIsValid } from 'maestro-shared/schema/Analysis/Residue/Residue';
import { isPPVSubPlanNumber } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import type { OmitDistributive } from 'maestro-shared/utils/typescript';
import { analysisReportDocumentsRepository } from '../../repositories/analysisReportDocumentsRepository';
import { analysisRepository } from '../../repositories/analysisRepository';
import { analysisResidueRepository } from '../../repositories/analysisResidueRepository';
import { kysely } from '../../repositories/kysely';
import { residueAnalyteRepository } from '../../repositories/residueAnalyteRepository';
import sampleItemRepository from '../../repositories/sampleItemRepository';
import { sampleRepository } from '../../repositories/sampleRepository';
import { documentService } from '../documentService';
import { ExtractError, ExtractLabError } from './extractError';
import type { ExportAnalysis, ExportDataSubstanceWithSSD2Id } from './index';

export type AnalysisWithResidueWithSSD2Id = Omit<ExportAnalysis, 'residues'> & {
  residues: ExportDataSubstanceWithSSD2Id[];
};

const findSpecificDataValue = async (
  sampleId: string,
  key: string
): Promise<string | undefined> => {
  const row = await kysely
    .selectFrom('sampleSpecificDataValues as sdv')
    .innerJoin('specificDataFields as sdf', 'sdf.id', 'sdv.fieldId')
    .leftJoin('specificDataFieldOptions as sdfo', 'sdfo.id', 'sdv.optionId')
    .where('sdv.sampleId', '=', sampleId)
    .where('sdf.key', '=', key)
    .select(['sdv.value', 'sdfo.value as optionValue'])
    .executeTakeFirst();

  return row?.value ?? row?.optionValue ?? undefined;
};

export const analysisHandler = async (
  analyse: AnalysisWithResidueWithSSD2Id,
  emailReceivedAt: Date
): Promise<{
  samplerId: string;
  sampleId: string;
  analysisId: string;
  documentId: string;
  samplerEmail: string;
  compliance: null | true;
  region: Region;
  department: Department | null;
  programmingPlanId: string;
  programmingSubPlanNumber: string;
  additionalSampler: { id: string; email: string } | null;
}> => {
  const {
    sampleId,
    programmingSubPlanNumber,
    analyseId: oldAnalyseId,
    samplerId,
    samplerEmail,
    additionalSamplerId,
    additionalSamplerEmail,
    region,
    department,
    programmingPlanId
  } = await kysely
    .selectFrom('samples')
    .innerJoin('users', 'samples.sampledBy', 'users.id')
    .leftJoin(
      'users as additionalSamplerUser',
      'additionalSamplerUser.id',
      'samples.additionalSampledBy'
    )
    .leftJoin('analysis', (join) =>
      join
        .onRef('analysis.sampleId', '=', 'samples.id')
        .on('analysis.itemNumber', '=', analyse.itemNumber)
        .on('analysis.copyNumber', '=', analyse.copyNumber)
    )
    .innerJoin(
      'programmingSubPlans',
      'programmingSubPlans.id',
      'samples.programmingSubPlanId'
    )
    .where('reference', '=', analyse.sampleReference)
    .select([
      'samples.id as sampleId',
      'programmingSubPlans.subPlanNumber as programmingSubPlanNumber',
      'analysis.id as analyseId',
      'users.email as samplerEmail',
      'users.id as samplerId',
      'additionalSamplerUser.id as additionalSamplerId',
      'additionalSamplerUser.email as additionalSamplerEmail',
      'samples.region as region',
      'samples.department as department',
      'programmingSubPlans.programmingPlanId as programmingPlanId'
    ])
    .executeTakeFirstOrThrow(
      () =>
        new ExtractLabError(
          `Impossible de trouver le prélèvement avec la référence ${analyse.sampleReference}`
        )
    );

  const sampleItem = await sampleItemRepository.findUnique(
    sampleId,
    analyse.itemNumber,
    analyse.copyNumber
  );

  if (!sampleItem) {
    const itemLetter = String.fromCharCode(64 + analyse.itemNumber);
    throw new ExtractError(
      `L'exemplaire ${itemLetter}-${analyse.copyNumber} n'existe pas pour le prélèvement ${analyse.sampleReference}`
    );
  }

  const sampleStage = await findSpecificDataValue(sampleId, 'stage');

  if (sampleStage === undefined) {
    throw new ExtractError(`Pas de stade de prélèvement`);
  }

  const matrixPart = isPPVSubPlanNumber(programmingSubPlanNumber)
    ? await findSpecificDataValue(sampleId, 'matrixPart')
    : undefined;

  const complexResidues = analyse.residues.filter(
    (
      r
    ): r is OmitDistributive<ExportDataSubstanceWithSSD2Id, 'ssd2Id'> & {
      ssd2Id: SSD2Id;
    } => r.ssd2Id !== null && isComplex(r.ssd2Id)
  );

  const simpleResidues = analyse.residues.filter(
    ({ ssd2Id }) => ssd2Id === null || !isComplex(ssd2Id)
  );

  const residues: (ExportDataSubstanceWithSSD2Id & {
    analytes?: ExportDataSubstanceWithSSD2Id[];
  })[] = [];

  const complexeResiduesIndex: Record<
    SSD2Id,
    ExportDataSubstanceWithSSD2Id & {
      analytes: ExportDataSubstanceWithSSD2Id[];
    }
  > = complexResidues.reduce(
    (acc, r) => {
      acc[r.ssd2Id] = { ...r, analytes: [] };
      return acc;
    },
    {} as Record<
      SSD2Id,
      ExportDataSubstanceWithSSD2Id & {
        analytes: ExportDataSubstanceWithSSD2Id[];
      }
    >
  );

  for (const residue of simpleResidues) {
    const residueSSD2Id = residue.ssd2Id;
    const complexResidue =
      residueSSD2Id !== null
        ? complexResidues.find(({ ssd2Id }) => {
            const referenceAnalytes = getAnalytes(ssd2Id);
            if (referenceAnalytes.size > 0) {
              return referenceAnalytes.has(residueSSD2Id);
            }
            return false;
          })
        : undefined;

    if (complexResidue !== undefined) {
      complexeResiduesIndex[complexResidue.ssd2Id].analytes.push(residue);
    } else {
      residues.push(residue);
    }
  }

  Object.values(complexeResiduesIndex).forEach((complexResidue) => {
    const { analytes, ssd2Id, result_kind } = complexResidue;
    if (analytes.length === 0 && ssd2Id && result_kind !== 'ND') {
      if (result_kind === 'NQ') {
        // D'après le métier: il n'existe pas de limite de détection sur les résidus
        // dont la définition est une somme. Un résidu complexe NQ sans analyte est
        // donc requalifié en Non Détecté.
        complexResidue.result_kind = 'ND';
      } else {
        //@ts-expect-error TS7053
        const name: string = SSD2Referential[ssd2Id].name;
        throw new ExtractError(
          `Le résidu complexe ${ssd2Id} ${name} est présent, mais n'a aucune analyte`
        );
      }
    }
  });

  residues.push(...Object.values(complexeResiduesIndex));

  //Vérifie si la LMR est obligatoire
  residues.forEach((r) => {
    if (
      r.result_kind !== 'ND' &&
      r.ssd2Id &&
      !LmrIsValid({
        stage: sampleStage,
        programmingSubPlanNumber,
        matrixPart,
        resultKind: r.result_kind,
        reference: r.ssd2Id ?? '',
        lmr: r.result_kind === 'Q' ? r.lmr : null
      })
    ) {
      throw new ExtractError(
        //@ts-expect-error TS7053
        `Le résidu ${SSD2Referential[r.ssd2Id].name} ${r.ssd2Id} n'a pas de LMR`
      );
    }
  });

  return await documentService.createDocument(
    analyse.pdfFile,
    'AnalysisReportDocument',
    null,
    async (documentId, trx) => {
      for (let i = 0; i < residues.length; i++) {
        const residue = residues[i];
        // Si c'est un résidu complexe NQ et que toutes ses analytes sont ND alors le résidu complexe est aussi ND
        if (
          residue.result_kind === 'NQ' &&
          'analytes' in residue &&
          residue.analytes?.every((a) => a.result_kind === 'ND')
        ) {
          residue.result_kind = 'ND';
        }
      }

      //Si aucune détection, on peut mettre la conformité à conforme
      const compliance: true | null = residues.every(
        ({ result_kind }) => result_kind === 'ND'
      )
        ? true
        : null;

      const newAnalysis: Omit<PartialAnalysis, 'id'> = {
        sampleId,
        itemNumber: analyse.itemNumber,
        copyNumber: analyse.copyNumber,
        status: compliance ? 'Completed' : 'InReview',
        createdBy: null,
        createdAt: new Date(),
        emailReceivedAt: emailReceivedAt,
        compliance,
        notesOnCompliance: analyse.notes
      };

      let analysisId: string;
      if (oldAnalyseId) {
        await analysisRepository.update({ ...newAnalysis, id: oldAnalyseId });
        await analysisResidueRepository.deleteByAnalysisId(oldAnalyseId, trx);
        analysisId = oldAnalyseId;
      } else {
        analysisId = await analysisRepository.insert(newAnalysis, trx);
      }

      await sampleRepository.evaluateSampleCompliance(sampleId);

      if (analyse.receiptDate) {
        await sampleItemRepository.update(
          sampleId,
          analyse.itemNumber,
          analyse.copyNumber,
          {
            sampleId,
            itemNumber: analyse.itemNumber,
            copyNumber: analyse.copyNumber,
            receiptDate: analyse.receiptDate
          },
          trx
        );
      }

      await analysisReportDocumentsRepository.insert(
        analysisId,
        documentId,
        trx
      );

      for (let i = 0; i < residues.length; i++) {
        const residue = residues[i];
        const residueNumber = i + 1;

        await analysisResidueRepository.insert(
          [
            {
              result: 'result' in residue ? residue.result : null,
              resultKind: residue.result_kind,
              lmr: 'lmr' in residue ? residue.lmr : null,
              analysisId,
              analysisMethod: residue.analysisMethod,
              residueNumber,
              reference: residue.ssd2Id,
              analysisDate: residue.analysisDate,
              lq: residue.lq ?? null,
              preciseMethod: residue.preciseMethod ?? null,
              unknownLabel:
                residue.ssd2Id === null ? residue.unknownLabel : null
            }
          ],
          trx
        );

        if (
          'analytes' in residue &&
          residue.analytes !== undefined &&
          residue.analytes.length > 0
        ) {
          await residueAnalyteRepository.insert(
            residue.analytes.map((analyte, j) => ({
              reference: analyte.ssd2Id,
              residueNumber,
              analyteNumber: j + 1,
              resultKind: analyte.result_kind,
              result: 'result' in analyte ? analyte.result : null,
              analysisId
            })),
            trx
          );
        }
      }

      return {
        samplerId,
        sampleId,
        analysisId,
        documentId,
        samplerEmail,
        compliance,
        region: region as Region,
        department: department as Department | null,
        programmingPlanId,
        programmingSubPlanNumber,
        additionalSampler:
          additionalSamplerId && additionalSamplerEmail
            ? { id: additionalSamplerId, email: additionalSamplerEmail }
            : null
      };
    }
  );
};
