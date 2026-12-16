import fs from 'node:fs';
import path from 'node:path';
import bwipjs from 'bwip-js';
import handlebars from 'handlebars';
import { isNil, now, uniq } from 'lodash-es';
import PdfGenerationError from 'maestro-shared/errors/pdfGenerationError';
import ProgrammingPlanMissingError from 'maestro-shared/errors/programmingPlanMissingError';
import UserMissingError from 'maestro-shared/errors/userMissingError';
import {
  DepartmentEstablishments,
  DepartmentLabels
} from 'maestro-shared/referential/Department';
import { LegalContextLabels } from 'maestro-shared/referential/LegalContext';
import { QuantityUnitLabels } from 'maestro-shared/referential/QuantityUnit';
import { Regions } from 'maestro-shared/referential/Region';
import type { SSD2Id } from 'maestro-shared/referential/Residue/SSD2Id';
import { SSD2IdLabel } from 'maestro-shared/referential/Residue/SSD2Referential';
import { getLaboratoryFullName } from 'maestro-shared/schema/Laboratory/Laboratory';
import {
  type MatrixReferential,
  matrixKindLabel
} from 'maestro-shared/schema/Matrix/MatrixReferential';
import { ContextLabels } from 'maestro-shared/schema/ProgrammingPlan/Context';
import { planDistributionKind } from 'maestro-shared/schema/ProgrammingPlan/DistributionKind';
import {
  isPPVSubPlanNumber,
  subPlanLabel
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import { sampleProcedureItems } from 'maestro-shared/schema/ProgrammingPlan/SampleProcedure';
import type { PartialSample } from 'maestro-shared/schema/Sample/Sample';
import {
  getSampleItemReference,
  type PartialSampleItem
} from 'maestro-shared/schema/Sample/SampleItem';
import { SampleItemRecipientKindLabels } from 'maestro-shared/schema/Sample/SampleItemRecipientKind';
import {
  getSampleMatrixLabel,
  getSampleMatrixLabels,
  type PartialSampleMatrix
} from 'maestro-shared/schema/Sample/SampleMatrix';
import { getFieldValueLabel } from 'maestro-shared/schema/SpecificData/getFieldValueLabel';
import {
  type SubstanceKind,
  SubstanceKindLabels
} from 'maestro-shared/schema/Substance/SubstanceKind';
import { formatMaestroDate } from 'maestro-shared/utils/date';
import puppeteer from 'puppeteer-core';
import companyWorkshopRepository from '../../repositories/companyWorkshopRepository';
import { documentRepository } from '../../repositories/documentRepository';
import { laboratoryRepository } from '../../repositories/laboratoryRepository';
import { matrixRepository } from '../../repositories/matrixRepository';
import { programmingPlanDomainRepository } from '../../repositories/programmingPlanDomainRepository';
import programmingPlanRepository from '../../repositories/programmingPlanRepository';
import { programmingSubPlanRepository } from '../../repositories/programmingSubPlanRepository';
import { specificDataFieldConfigRepository } from '../../repositories/specificDataFieldConfigRepository';
import { userRepository } from '../../repositories/userRepository';
import {
  assetsPath,
  partialsPath,
  type Template,
  templateContent,
  templateStylePath
} from '../../templates/templates';
import config from '../../utils/config';
import {
  numeroDAPFromReference,
  referencesFromSample,
  SampleReference
} from '../ediSacha/sachaReferences';
import { buildSampleItems } from '../sampleItemService';

const dsfrDistPath = path.join(
  import.meta.dirname,
  '../../../node_modules/@gouvfr/dsfr/dist'
);

export const getMatrixSectionItems = (
  referential: MatrixReferential,
  matrices: PartialSampleMatrix[] | null | undefined
) =>
  matrices?.length
    ? matrices.map((matrix) => ({
        matrixKind: matrix.matrixKind
          ? matrixKindLabel(referential, matrix.matrixKind)
          : '',
        matrix: getSampleMatrixLabel(referential, matrix)
      }))
    : [{ matrixKind: '', matrix: '' }];

export const getSubstancesSections = (
  substanceKinds: SubstanceKind[],
  {
    matrix,
    monoSubstances,
    multiSubstances
  }: {
    matrix: string;
    monoSubstances?: SSD2Id[] | null;
    multiSubstances?: SSD2Id[] | null;
  }
) => {
  const substancesSections = uniq(substanceKinds).map((substanceKind) => {
    if (substanceKind !== 'Mono' && substanceKind !== 'Multi') {
      return {
        label: SubstanceKindLabels[substanceKind],
        substances: [],
        withEmptyLines: false
      };
    }
    if (!matrix) {
      return {
        label: SubstanceKindLabels[substanceKind],
        substances: [],
        withEmptyLines: true
      };
    }
    return {
      label:
        substanceKind === 'Mono'
          ? SubstanceKindLabels.Mono
          : `${SubstanceKindLabels.Multi} dont :`,
      substances: (
        (substanceKind === 'Mono' ? monoSubstances : multiSubstances) ?? []
      ).map((substance) => SSD2IdLabel[substance]),
      withEmptyLines: false
    };
  });
  return {
    substancesSections,
    substancesColClass: substancesSections.length > 1 ? 'fr-col-6' : 'fr-col-12'
  };
};

const generatePDF = async (template: Template, data: unknown) => {
  handlebars.registerHelper(
    'breaklines',
    (text) =>
      new handlebars.SafeString(
        handlebars.escapeExpression(text).replace(/(\r\n|\n|\r)/gm, '<br>')
      )
  );
  handlebars.registerHelper('eq', (a, b) => a === b);

  handlebars.registerHelper('inlineImage', (relativePath) => {
    const imagePath = assetsPath(relativePath);
    const imageBuffer = fs.readFileSync(imagePath);
    const base64Image = imageBuffer.toString('base64');
    return `data:image/svg+xml;base64,${base64Image}`;
  });

  handlebars.registerHelper('inc', (value) => parseInt(value, 10) + 1);

  handlebars.registerHelper('or', (a, b) => a || b);

  handlebars.registerHelper('and', (a, b) => a && b);

  handlebars.registerHelper(
    'isDefinedArray',
    function (this: any, arr: any, options: any) {
      return Array.isArray(arr) ? options.fn(this) : options.inverse(this);
    }
  );

  handlebars.registerHelper(
    'isEmpty',
    (a?: string | null) => isNil(a) || String(a).trim() === ''
  );

  const partialsDir = partialsPath();
  if (fs.existsSync(partialsDir)) {
    for (const file of fs.readdirSync(partialsDir)) {
      if (file.endsWith('.hbs')) {
        const name = file.replace('.hbs', '');
        const content = fs.readFileSync(path.join(partialsDir, file), 'utf8');
        handlebars.registerPartial(name, content);
      }
    }
  }

  const compiledTemplate = handlebars.compile(templateContent(template));
  const htmlContent = compiledTemplate(data);

  const launchArgs = JSON.stringify({
    args: ['--disable-web-security']
  });

  try {
    const browser = await puppeteer.connect({
      browserWSEndpoint: `${config.browserlessUrl}&launch=${launchArgs}`
    });
    const page = await browser.newPage();
    await page.emulateMediaType('print');
    await page.setContent(htmlContent);
    let dsfrStyleSheet = fs.readFileSync(
      path.join(dsfrDistPath, 'dsfr.min.css'),
      'utf8'
    );
    const marianneFontFiles = fs
      .readdirSync(path.join(dsfrDistPath, 'fonts'))
      .filter(
        (fontFile) =>
          fontFile.startsWith('Marianne') && fontFile.endsWith('.woff2')
      );
    for (const fontFile of marianneFontFiles) {
      const font = fs.readFileSync(path.join(dsfrDistPath, 'fonts', fontFile));
      dsfrStyleSheet = dsfrStyleSheet.replaceAll(
        `fonts/${fontFile}`,
        `data:font/woff2;base64,${font.toString('base64')}`
      );
    }

    await page.addStyleTag({
      content: dsfrStyleSheet.replaceAll(
        '@media (min-width: 62em)',
        '@media (min-width: 48em)'
      )
    });

    await page.addStyleTag({
      path: assetsPath('template.css')
    });

    await page.addStyleTag({
      path: templateStylePath(template)
    });

    //  debug only
    // const fullHtml = await page.content();
    // fs.writeFileSync('/tmp/debug-pdf.html', fullHtml);
    // console.log('Debug: open /tmp/debug-pdf.html in your browser');

    const pdfBuffer = Buffer.from(
      await page.pdf({
        printBackground: true,
        displayHeaderFooter: true,
        footerTemplate: `
      <style>
        footer {
          text-align: center;
          width: 100%;
          font-size:14px; 
          line-height:1;
        }
      </style>
      <footer>
        <span class="pageNumber"></span> sur <span class="totalPages"></span>
      </footer>`,
        margin: {
          bottom: '40px'
        }
      })
    );
    await browser.close();
    return pdfBuffer;
  } catch (e: any) {
    console.error(e);
    throw new PdfGenerationError();
  }
};

const getBarcodeSvg = (barcodeReference: string) => {
  return bwipjs.toSVG({
    bcid: 'code128',
    text: barcodeReference,
    scale: 3,
    width: 60,
    height: 15,
    includetext: true,
    textxalign: 'center',
    textsize: 15,
    textyoffset: -5
  });
};
const generateSamplePDF = async (
  sample: PartialSample,
  sampleItems: PartialSampleItem[],
  itemNumber: number | undefined,
  copyNumber: number,
  fullVersion: boolean,
  template: Extract<Template, 'supportDocument' | 'sampleEmptyForm'>
) => {
  const programmingPlan = await programmingPlanRepository.findUnique(
    sample.programmingPlanId
  );

  if (!programmingPlan) {
    throw new ProgrammingPlanMissingError(sample.programmingPlanId);
  }

  const sampler = await userRepository.findUnique(sample.sampler.id);
  if (!sampler) {
    throw new UserMissingError(sample.sampler.id);
  }

  const subPlan = await programmingSubPlanRepository.findUnique(
    sample.programmingSubPlanId
  );
  const subPlanNumber = subPlan?.subPlanNumber ?? '';
  const matrixReferential = await matrixRepository.findReferential();

  const fieldConfigs =
    await specificDataFieldConfigRepository.findByPlanSubPlan(
      sample.programmingSubPlanId
    );

  const additionalSampler = sample.additionalSampler
    ? await userRepository.findUnique(sample.additionalSampler.id)
    : null;

  const emptySampleItems = buildSampleItems(
    sample.id,
    subPlan?.echantillons ?? [],
    {
      withOptionalCopies: true
    }
  );

  const sampleDocuments = await documentRepository.findMany({
    sampleId: sample.id
  });

  const currentSampleItem = sampleItems.find(
    (item) => item.itemNumber === itemNumber && item.copyNumber === copyNumber
  );

  const laboratories = await laboratoryRepository.findMany({
    programmingPlanIds: [sample.programmingPlanId]
  });

  const currentLaboratory = currentSampleItem?.laboratoryId
    ? laboratories.find((lab) => lab.id === currentSampleItem?.laboratoryId)
    : null;

  const reference =
    itemNumber === undefined
      ? sample.reference
      : getSampleItemReference(sample, itemNumber, copyNumber);

  //Rétro compatible avec les anciens formats
  const sampleReference =
    SampleReference.safeParse(sample.reference).data ?? null;

  const barcodeReference =
    itemNumber !== undefined && sampleReference && (subPlan?.withSacha ?? false)
      ? numeroDAPFromReference(sampleReference)
      : reference;

  const barcodeSvg = getBarcodeSvg(barcodeReference);

  const matrixPartField = fieldConfigs.find(
    (c) => c.field.key === 'matrixPart'
  )?.field;

  const domain = await programmingPlanDomainRepository.findUnique(
    programmingPlan.domainId
  );

  const planLabel = `${domain?.label ?? ''} / ${subPlanNumber}${subPlan ? ` - ${subPlanLabel(matrixReferential, subPlan)}` : ''}`;

  const companyWorkshops = sample.company?.siret
    ? await companyWorkshopRepository.findMany(sample.company.siret)
    : [];

  return generatePDF(template, {
    fullVersion,
    ...sample,
    showCompanyWorkshop:
      !isNil(sample.companyWorkshop) ||
      isNil(sample.company) ||
      companyWorkshops.length > 0,
    subPlanNumber,
    sampleItems: (sampleItems.length > 0 ? sampleItems : emptySampleItems).map(
      (sampleItem) => ({
        ...sampleItem,
        quantity: `${sampleItem.quantity ?? ''}${
          sampleItem.quantityUnit
            ? ` ${QuantityUnitLabels[sampleItem.quantityUnit]}`
            : ''
        }`,
        recipientKind: sampleItem.recipientKind
          ? SampleItemRecipientKindLabels[sampleItem.recipientKind]
          : '',
        currentItem:
          sampleItem.itemNumber === itemNumber &&
          sampleItem.copyNumber === copyNumber,
        laboratory: !isNil(sampleItem.laboratoryId)
          ? laboratories.find((lab) => lab.id === sampleItem.laboratoryId)
          : null,
        substanceKindsLabel: (sampleItem.substanceKinds ?? [])
          .map((substanceKind) => SubstanceKindLabels[substanceKind])
          .join(', '),
        barcode: sampleReference
          ? getBarcodeSvg(
              referencesFromSample(
                sampleReference,
                sample.sentAt ? new Date(sample.sentAt).getTime() : now(),
                itemNumber ?? 1
              ).numeroEtiquette
            )
          : undefined
      })
    ),
    itemNumber,
    copyNumber,
    sampler,
    additionalSampler,
    laboratory: !isNil(currentLaboratory)
      ? {
          ...currentLaboratory,
          fullName: getLaboratoryFullName(currentLaboratory)
        }
      : null,
    ...getSubstancesSections(currentSampleItem?.substanceKinds ?? [], {
      matrix: getSampleMatrixLabels(matrixReferential, sample.matrices).join(
        ', '
      ),
      monoSubstances: sample.monoSubstances,
      multiSubstances: sample.multiSubstances
    }),
    reference,
    sampledDate: formatMaestroDate(sample.sampledDate),
    context: sample.context ? ContextLabels[sample.context] : '',
    legalContext: sample.legalContext
      ? LegalContextLabels[sample.legalContext]
      : '',
    matrices: getMatrixSectionItems(matrixReferential, sample.matrices),
    sampleProcedureItems: sampleProcedureItems(
      matrixReferential,
      subPlan?.sampleProcedure,
      sample.matrices
    ),
    matrixPart: matrixPartField
      ? (getFieldValueLabel(
          matrixPartField,
          sample.specificData['matrixPart']
        ) ?? '')
      : '',
    specificDataItems: fieldConfigs
      .filter((fc) => fc.field.key !== 'releaseControl')
      .map((fc) => ({
        label: fc.field.label,
        value: getFieldValueLabel(fc.field, sample.specificData[fc.field.key])
      })),
    releaseControl: isPPVSubPlanNumber(subPlanNumber)
      ? sample.specificData.releaseControl
      : undefined,
    establishment:
      planDistributionKind(programmingPlan) === 'REGIONAL'
        ? Regions[sample.region].establishment
        : sample.department
          ? DepartmentEstablishments[sample.department]
          : undefined,
    department: sample.department ? DepartmentLabels[sample.department] : '',
    hasNoteToSampler:
      sampleItems.some(
        (sampleItem) => sampleItem.recipientKind === 'Sampler'
      ) || sampleItems.length === 0,
    sampleDocuments,
    barcodeSvg,
    plan: planLabel,
    isPPVSubPlan: isPPVSubPlanNumber(subPlanNumber)
  });
};

const generateSampleSupportPDF = (
  sample: PartialSample,
  sampleItems: PartialSampleItem[],
  itemNumber: number,
  copyNumber: number,
  fullVersion: boolean
) => {
  return generateSamplePDF(
    sample,
    sampleItems,
    itemNumber,
    copyNumber,
    fullVersion,
    'supportDocument'
  );
};

const generateSampleEmptyFormPDF = async (sample: PartialSample) => {
  //FIXME on devrait pas ajouter les modalités d'échantillonnages ?
  return generateSamplePDF(sample, [], undefined, 1, true, 'sampleEmptyForm');
};

export const pdfService = {
  generateSampleSupportPDF,
  generateSampleEmptyFormPDF
};
