import Button from '@codegouvfr/react-dsfr/Button';
import { cx } from '@codegouvfr/react-dsfr/fr/cx';
import clsx from 'clsx';
import { isNil, sumBy } from 'lodash-es';
import type { Department } from 'maestro-shared/referential/Department';
import { type Region, RegionList } from 'maestro-shared/referential/Region';
import type { Company } from 'maestro-shared/schema/Company/Company';
import type { LocalPrescription } from 'maestro-shared/schema/LocalPrescription/LocalPrescription';
import { hasUnviewedChange } from 'maestro-shared/schema/LocalPrescription/LocalPrescriptionChange';
import {
  type LocalPrescriptionKey,
  type LocalPrescriptionKeyString,
  toLocalPrescriptionKeyString
} from 'maestro-shared/schema/LocalPrescription/LocalPrescriptionKey';
import type { SubstanceKindLaboratory } from 'maestro-shared/schema/LocalPrescription/LocalPrescriptionSubstanceKindLaboratory';
import {
  hasPrescriptionPermission,
  type Prescription
} from 'maestro-shared/schema/Prescription/Prescription';
import {
  planDistributionKind,
  subPlanDistributionKind
} from 'maestro-shared/schema/ProgrammingPlan/DistributionKind';
import {
  hasCompanyEchelon,
  hasDepartmentalEchelon
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanEchelon';
import type { ProgrammingPlanChecked } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlans';
import type { ProgrammingSubPlan } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import { sampleProcedureItems } from 'maestro-shared/schema/ProgrammingPlan/SampleProcedure';
import { getSubPlanMatrixLabels } from 'maestro-shared/schema/ProgrammingPlan/SubPlanMatrices';
import { SubstanceKindLabels } from 'maestro-shared/schema/Substance/SubstanceKind';
import { memo, useContext, useState } from 'react';
import DistributionCountCell from 'src/components/DistributionCountCell/DistributionCountCell';
import LaboratorySelect from 'src/components/LaboratorySelect/LaboratorySelect';
import PrescriptionDistributionBadge from 'src/components/Prescription/PrescriptionDistributionBadge/PrescriptionDistributionBadge';
import SelectionCheckbox from 'src/components/SelectionCheckbox/SelectionCheckbox';
import { useAuthentication } from 'src/hooks/useAuthentication';
import { useMatrixReferential } from 'src/hooks/useMatrixReferential';
import { ApiClientContext } from 'src/services/apiClient';
import { getDocumentDownloadURL } from 'src/services/document.service';
import {
  assignSampleLaboratory,
  groupSubstanceKindsLaboratoriesBySample,
  subPlanSubstanceKindsLaboratories
} from 'src/utils/sampleLaboratories';
import { pluralize } from 'src/utils/stringUtils';
import PrescriptionSubstances from '../../../components/Prescription/PrescriptionSubstances/PrescriptionSubstances';
import { findPrescriptionPlan } from '../prescriptionPlan';
import {
  bySubstanceKindLabel,
  Colgroup,
  PrescriptionSampleCountInput
} from './ProgrammingPrescriptionTableParts';

interface Props {
  prescription: Prescription;
  plan: ProgrammingPlanChecked;
  subPlan: ProgrammingSubPlan | undefined;
  programmingPlans: ProgrammingPlanChecked[];
  localPrescriptions: LocalPrescription[];
  ownRegionalPrescription: LocalPrescription | undefined;
  rowSubLocalPrescriptions: LocalPrescription[];
  rowCommentCount: number;
  isSelected: boolean;
  isSamplerView: boolean;
  showCheckboxColumn: boolean;
  showLaboratoryColumn: boolean;
  columnCount: number;
  departmentList: Department[];
  companies: Company[];
  region?: Region;
  department?: Department;
  pendingLocalKeys?: Set<LocalPrescriptionKeyString>;
  pendingLaboratoryKeys?: Set<LocalPrescriptionKeyString>;
  pendingPrescriptionIds?: Set<string>;
  onChangeLocalPrescriptionCount: (
    key: LocalPrescriptionKey,
    count: number
  ) => void;
  onChangeLocalPrescriptionLaboratories?: (
    key: LocalPrescriptionKey,
    substanceKindsLaboratories: SubstanceKindLaboratory[]
  ) => void;
  onChangePrescriptionSampleCount?: (
    prescription: Prescription,
    sampleCount: number
  ) => void;
  onTogglePrescriptionSelection?: (prescription: Prescription) => void;
  onOpenComments?: (prescription: Prescription) => void;
  registerRowWrapper: (
    prescriptionId: string,
    el: HTMLDivElement | null
  ) => void;
  onRowScroll: (source: HTMLDivElement) => void;
}

const ProgrammingPrescriptionRow = ({
  prescription,
  plan,
  subPlan,
  programmingPlans,
  localPrescriptions,
  ownRegionalPrescription,
  rowSubLocalPrescriptions,
  rowCommentCount,
  isSelected,
  isSamplerView,
  showCheckboxColumn,
  showLaboratoryColumn,
  columnCount,
  departmentList,
  companies,
  region,
  department,
  pendingLocalKeys,
  pendingLaboratoryKeys,
  pendingPrescriptionIds,
  onChangeLocalPrescriptionCount,
  onChangeLocalPrescriptionLaboratories,
  onChangePrescriptionSampleCount,
  onTogglePrescriptionSelection,
  onOpenComments,
  registerRowWrapper,
  onRowScroll
}: Props) => {
  const { hasUserLocalPrescriptionPermission, hasUserPermission, userRole } =
    useAuthentication();
  const matrixReferential = useMatrixReferential();
  const [isExpanded, setIsExpanded] = useState(false);
  const apiClient = useContext(ApiClientContext);
  const { data: planDocuments = [] } = apiClient.useFindResourcesQuery(
    { programmingPlanIds: [plan.id] },
    { skip: !isExpanded }
  );
  const technicalInstruction = planDocuments.find(
    ({ kind }) => kind === 'TechnicalInstruction'
  );
  const sampleProcedure = sampleProcedureItems(
    matrixReferential,
    subPlan?.sampleProcedure,
    null
  );

  const totalSampleCount = sumBy(localPrescriptions, 'sampleCount');
  const showDistributionBadge =
    !isSamplerView &&
    (prescription.sampleCount !== 0 || totalSampleCount !== 0);
  const regionDistributedCount = sumBy(rowSubLocalPrescriptions, 'sampleCount');
  const distributesBelow = department
    ? !isNil(subPlan) && hasCompanyEchelon(subPlanDistributionKind(subPlan))
    : hasDepartmentalEchelon(planDistributionKind(plan));
  const showRegionDistributionBadge =
    !isSamplerView &&
    distributesBelow &&
    ((ownRegionalPrescription?.sampleCount ?? 0) !== 0 ||
      regionDistributedCount !== 0);
  const rowHasUnviewedChange = region
    ? hasUnviewedChange(ownRegionalPrescription?.changedAt)
    : localPrescriptions.some((_) => hasUnviewedChange(_.changedAt));
  const rowLocalPrescriptionByRegion = new Map(
    localPrescriptions
      .filter((_) => isNil(_.department))
      .map((_) => [_.region, _] as const)
  );
  const showComments =
    planDistributionKind(plan) === 'REGIONAL' &&
    hasUserPermission('commentPrescription') &&
    !!onOpenComments;
  const showRowLaboratoryCells =
    (!hasDepartmentalEchelon(planDistributionKind(plan)) || department) &&
    !!ownRegionalPrescription;
  const rowSubstanceKindsLaboratories: SubstanceKindLaboratory[] = (
    showRowLaboratoryCells
      ? subPlanSubstanceKindsLaboratories(
          subPlan?.substanceKinds ?? [],
          (ownRegionalPrescription?.substanceKindsLaboratories ??
            []) as SubstanceKindLaboratory[]
        )
      : []
  ).toSorted(bySubstanceKindLabel);
  const rowSampleLaboratories = groupSubstanceKindsLaboratoriesBySample(
    subPlan?.echantillons ?? null,
    rowSubstanceKindsLaboratories
  );
  return (
    <>
      <div
        className={clsx('table-scroll-wrapper', 'prescription-row-wrapper')}
        ref={(el) => registerRowWrapper(prescription.id, el)}
        onScroll={(e) => onRowScroll(e.currentTarget)}
      >
        <div
          className={clsx(
            'fr-table',
            'fr-table--bordered',
            'fr-table--no-caption',
            'fr-table--no-scroll'
          )}
        >
          <table>
            <Colgroup
              columnCount={columnCount}
              showLaboratoryColumn={showLaboratoryColumn}
              showCheckboxColumn={showCheckboxColumn}
              wideColumns={!!department}
            />
            <tbody>
              <tr
                className={clsx(
                  rowHasUnviewedChange && 'prescription-row--changed'
                )}
              >
                {showCheckboxColumn && (
                  <td className="checkbox-cell">
                    <SelectionCheckbox
                      checked={isSelected}
                      onChange={() =>
                        onTogglePrescriptionSelection?.(prescription)
                      }
                    />
                  </td>
                )}
                <td className="n-cell">
                  <div className="row-reference">
                    {subPlan?.subPlanNumber}
                    <Button
                      iconId={
                        isExpanded
                          ? 'fr-icon-arrow-up-s-line'
                          : 'fr-icon-arrow-down-s-line'
                      }
                      priority="tertiary no outline"
                      size="small"
                      title={isExpanded ? 'Réduire' : 'Voir les détails'}
                      onClick={() => setIsExpanded((prev) => !prev)}
                    />
                  </div>
                </td>
                <td
                  className={clsx(
                    'matrice-cell',
                    cx('fr-text--bold'),
                    'border-left'
                  )}
                  data-testid={`matrix-${prescription.id}`}
                >
                  <div className="matrice-cell__content">
                    <span className="matrice-cell__title">
                      {getSubPlanMatrixLabels(
                        matrixReferential,
                        subPlan?.matrices ?? null
                      ).join(', ')}
                    </span>
                    {showComments && rowCommentCount > 0 && (
                      <Button
                        className="prescription-comments-badge"
                        priority="tertiary no outline"
                        size="small"
                        title={`${rowCommentCount} ${pluralize(rowCommentCount)('commentaire')}`}
                        onClick={() => onOpenComments(prescription)}
                      >
                        <span
                          className={cx('fr-icon-chat-3-line')}
                          aria-hidden="true"
                        />
                        <span className="prescription-comments-badge__count">
                          {rowCommentCount}
                        </span>
                      </Button>
                    )}
                  </div>
                </td>
                <td className={clsx('analyte-cell', 'border-left')}>
                  {showRowLaboratoryCells ? (
                    <div className="analyte-lines">
                      {rowSampleLaboratories.map(({ substanceKinds }) => (
                        <div key={substanceKinds.join('_')}>
                          {substanceKinds
                            .map(
                              (substanceKind) =>
                                SubstanceKindLabels[substanceKind]
                            )
                            .join(', ')}
                        </div>
                      ))}
                    </div>
                  ) : (
                    (subPlan?.substanceKinds ?? [])
                      .map((sk) => SubstanceKindLabels[sk])
                      .toSorted((a, b) => a.localeCompare(b, 'fr'))
                      .join(', ')
                  )}
                </td>
                <td className={clsx('prelevements-cell', 'border-left')}>
                  {region && rowHasUnviewedChange && (
                    <span
                      className={clsx(
                        cx('fr-icon-flashlight-fill', 'fr-icon--sm'),
                        'prescription-sample-count-cell-icon'
                      )}
                      aria-hidden
                    />
                  )}
                  {region ? (
                    planDistributionKind(plan) === 'REGIONAL' &&
                    ownRegionalPrescription ? (
                      <div
                        className={clsx(
                          'prescription-sample-count-cell',
                          rowHasUnviewedChange &&
                            'prescription-sample-count-cell--changed'
                        )}
                      >
                        <DistributionCountCell
                          localPrescription={ownRegionalPrescription}
                          isEditable={
                            hasUserLocalPrescriptionPermission(
                              plan,
                              subPlan,
                              ownRegionalPrescription
                            )?.updateSampleCount
                          }
                          isPending={pendingLocalKeys?.has(
                            toLocalPrescriptionKeyString({
                              prescriptionId: prescription.id,
                              region,
                              department: undefined,
                              companySiret: undefined
                            })
                          )}
                          onChange={async (value) =>
                            onChangeLocalPrescriptionCount(
                              {
                                prescriptionId: prescription.id,
                                region
                              },
                              value
                            )
                          }
                        />
                        {rowHasUnviewedChange &&
                          !isNil(
                            ownRegionalPrescription.previousSampleCount
                          ) && (
                            <div className="previous-sample-count">
                              Avant :{' '}
                              {ownRegionalPrescription.previousSampleCount}
                            </div>
                          )}
                      </div>
                    ) : (
                      <div
                        className={clsx(
                          'prescription-sample-count-cell',
                          'prescription-sample-count-cell--read',
                          rowHasUnviewedChange &&
                            'prescription-sample-count-cell--changed'
                        )}
                      >
                        <div className="prescription-sample-count-cell__value-row">
                          <div>{ownRegionalPrescription?.sampleCount ?? 0}</div>
                          {showRegionDistributionBadge && (
                            <PrescriptionDistributionBadge
                              sampleCount={
                                ownRegionalPrescription?.sampleCount ?? 0
                              }
                              distributedCount={regionDistributedCount}
                              small
                            />
                          )}
                        </div>
                        {rowHasUnviewedChange &&
                          !isNil(
                            ownRegionalPrescription?.previousSampleCount
                          ) && (
                            <div className="previous-sample-count">
                              Avant :{' '}
                              {ownRegionalPrescription.previousSampleCount}
                            </div>
                          )}
                      </div>
                    )
                  ) : (
                    (() => {
                      const isNationalEditable =
                        userRole &&
                        hasPrescriptionPermission(userRole, plan).update &&
                        onChangePrescriptionSampleCount;
                      return (
                        <div
                          className={clsx(
                            'prescription-sample-count-cell',
                            isNationalEditable
                              ? 'prescription-sample-count-cell--edit'
                              : 'prescription-sample-count-cell--read'
                          )}
                        >
                          {isNationalEditable ? (
                            <>
                              <PrescriptionSampleCountInput
                                value={prescription.sampleCount}
                                isPending={pendingPrescriptionIds?.has(
                                  prescription.id
                                )}
                                onChange={(v) =>
                                  onChangePrescriptionSampleCount(
                                    prescription,
                                    v
                                  )
                                }
                              />
                              {showDistributionBadge && (
                                <PrescriptionDistributionBadge
                                  sampleCount={prescription.sampleCount}
                                  distributedCount={totalSampleCount}
                                  small
                                />
                              )}
                            </>
                          ) : (
                            <div className="prescription-sample-count-cell__value-row">
                              <div>{prescription.sampleCount}</div>
                              {showDistributionBadge && (
                                <PrescriptionDistributionBadge
                                  sampleCount={prescription.sampleCount}
                                  distributedCount={totalSampleCount}
                                  small
                                />
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()
                  )}
                </td>
                {showLaboratoryColumn && (
                  <td className={clsx('laboratoire-cell', 'border-right')}>
                    {showRowLaboratoryCells
                      ? (() => {
                          const isEditable = hasUserLocalPrescriptionPermission(
                            plan,
                            subPlan,
                            ownRegionalPrescription
                          )?.updateLaboratories;
                          const isLaboratoryPending =
                            region &&
                            pendingLaboratoryKeys?.has(
                              toLocalPrescriptionKeyString({
                                prescriptionId: prescription.id,
                                region,
                                department,
                                companySiret: undefined
                              })
                            );
                          return rowSampleLaboratories.map(
                            (sampleLaboratory) => (
                              <div
                                className="lab-line"
                                key={sampleLaboratory.substanceKinds.join('_')}
                              >
                                <LaboratorySelect
                                  programmingPlanId={plan.id}
                                  programmingSubPlanId={
                                    prescription.programmingSubPlanId
                                  }
                                  substanceKinds={
                                    sampleLaboratory.substanceKinds
                                  }
                                  laboratoryId={sampleLaboratory.laboratoryId}
                                  readonly={!isEditable}
                                  pending={isLaboratoryPending}
                                  hideLabel
                                  onSelect={(laboratoryId) =>
                                    onChangeLocalPrescriptionLaboratories?.(
                                      {
                                        prescriptionId: prescription.id,
                                        region: region as Region,
                                        department
                                      },
                                      assignSampleLaboratory(
                                        rowSubstanceKindsLaboratories,
                                        sampleLaboratory.substanceKinds,
                                        laboratoryId
                                      )
                                    )
                                  }
                                />
                              </div>
                            )
                          );
                        })()
                      : null}
                  </td>
                )}
                {!isSamplerView &&
                  (department
                    ? companies.map((company, columnIdx) => {
                        const localPrescription = rowSubLocalPrescriptions.find(
                          (r) => r.companySiret === company.siret
                        ) ?? {
                          prescriptionId: prescription.id,
                          region: region as Region,
                          department,
                          companySiret: company.siret,
                          sampleCount: 0
                        };
                        return (
                          <td
                            className={clsx('align-center', {
                              'border-left': columnIdx !== 0
                            })}
                            data-testid={`cell-${prescription.id}`}
                            key={`cell-${prescription.id}-${company.siret}`}
                          >
                            {subPlan &&
                            subPlanDistributionKind(subPlan) ===
                              'SLAUGHTERHOUSE' ? (
                              <DistributionCountCell
                                localPrescription={localPrescription}
                                isEditable={
                                  hasUserLocalPrescriptionPermission(
                                    plan,
                                    subPlan,
                                    localPrescription
                                  )?.distributeToSlaughterhouses
                                }
                                isPending={pendingLocalKeys?.has(
                                  toLocalPrescriptionKeyString({
                                    prescriptionId:
                                      localPrescription.prescriptionId,
                                    region: localPrescription.region,
                                    department: localPrescription.department,
                                    companySiret: localPrescription.companySiret
                                  })
                                )}
                                onChange={async (value) =>
                                  onChangeLocalPrescriptionCount(
                                    {
                                      prescriptionId:
                                        localPrescription.prescriptionId,
                                      region: localPrescription.region,
                                      department: localPrescription.department,
                                      companySiret:
                                        localPrescription.companySiret
                                    },
                                    value
                                  )
                                }
                              />
                            ) : (
                              'N/A'
                            )}
                          </td>
                        );
                      })
                    : region
                      ? departmentList.map((departmentColumn, columnIdx) => {
                          const localPrescription =
                            rowSubLocalPrescriptions.find(
                              (r) => r.department === departmentColumn
                            );
                          return (
                            <td
                              className={clsx('align-center', {
                                'border-left': columnIdx !== 0
                              })}
                              data-testid={`cell-${prescription.id}`}
                              key={`cell-${prescription.id}-${departmentColumn}`}
                            >
                              {localPrescription ? (
                                <DistributionCountCell
                                  localPrescription={localPrescription}
                                  isEditable={
                                    hasUserLocalPrescriptionPermission(
                                      plan,
                                      subPlan,
                                      localPrescription
                                    )?.distributeToDepartments
                                  }
                                  isPending={pendingLocalKeys?.has(
                                    toLocalPrescriptionKeyString({
                                      prescriptionId:
                                        localPrescription.prescriptionId,
                                      region: localPrescription.region,
                                      department: localPrescription.department,
                                      companySiret: undefined
                                    })
                                  )}
                                  onChange={async (value) =>
                                    onChangeLocalPrescriptionCount(
                                      {
                                        prescriptionId:
                                          localPrescription.prescriptionId,
                                        region: localPrescription.region,
                                        department: localPrescription.department
                                      },
                                      value
                                    )
                                  }
                                />
                              ) : isNil(subPlan) ||
                                subPlanDistributionKind(subPlan) !==
                                  'SLAUGHTERHOUSE' ? (
                                'N/A'
                              ) : null}
                            </td>
                          );
                        })
                      : RegionList.map((regionColumn, columnIdx) => {
                          const localPrescription =
                            rowLocalPrescriptionByRegion.get(regionColumn);
                          if (!localPrescription) {
                            return (
                              <td
                                className={clsx('align-center', {
                                  'border-left': columnIdx !== 0
                                })}
                                data-testid={`cell-${prescription.id}`}
                                key={`cell-${prescription.id}-${regionColumn}`}
                              >
                                0
                              </td>
                            );
                          }
                          return (
                            <td
                              className={clsx({
                                'border-left': columnIdx !== 0
                              })}
                              data-testid={`cell-${prescription.id}`}
                              key={`cell-${prescription.id}-${regionColumn}`}
                            >
                              <div className="prescription-sample-count-cell">
                                <DistributionCountCell
                                  localPrescription={localPrescription}
                                  isEditable={
                                    hasUserLocalPrescriptionPermission(
                                      plan,
                                      subPlan,
                                      localPrescription
                                    )?.updateSampleCount
                                  }
                                  isPending={pendingLocalKeys?.has(
                                    toLocalPrescriptionKeyString({
                                      prescriptionId:
                                        localPrescription.prescriptionId,
                                      region: localPrescription.region,
                                      department: undefined,
                                      companySiret: undefined
                                    })
                                  )}
                                  onChange={async (value) =>
                                    onChangeLocalPrescriptionCount(
                                      {
                                        prescriptionId:
                                          localPrescription.prescriptionId,
                                        region: localPrescription.region
                                      },
                                      value
                                    )
                                  }
                                />
                                {hasUnviewedChange(
                                  localPrescription.changedAt
                                ) &&
                                  !isNil(
                                    localPrescription.previousSampleCount
                                  ) && (
                                    <div className="previous-sample-count">
                                      Avant :{' '}
                                      {localPrescription.previousSampleCount}
                                    </div>
                                  )}
                              </div>
                            </td>
                          );
                        }))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      {isExpanded && (
        <div className="prescription-expanded-content">
          <div className={cx('fr-grid-row', 'fr-grid-row--gutters')}>
            <div className={cx('fr-col-3')}>
              {showComments && (
                <div className={cx('fr-mb-3w')}>
                  <div className="d-flex-align-center">
                    <span className={cx('fr-icon-chat-3-line', 'fr-pr-1v')} />
                    <b>Commentaires</b>
                  </div>
                  <Button
                    className="prescription-comments-link"
                    priority="tertiary no outline"
                    onClick={() => onOpenComments(prescription)}
                  >
                    {rowCommentCount}{' '}
                    {pluralize(rowCommentCount)('commentaire')}
                  </Button>
                </div>
              )}
              <div className={cx('fr-mb-3w')}>
                <div className="d-flex-align-center">
                  <span className={cx('fr-icon-chat-quote-line', 'fr-pr-1v')} />
                  <b>Notes</b>
                </div>
                {subPlan?.notes ?? 'Aucune note'}
              </div>
              <div>
                <div className="d-flex-align-center">
                  <span className={cx('fr-icon-chat-quote-line', 'fr-pr-1v')} />
                  <b>Consignes</b>
                </div>
                {subPlan?.programmingInstruction ?? 'Aucune consigne'}
              </div>
            </div>
            <div className={cx('fr-col-3')}>
              <div className="d-flex-align-center">
                <span className={cx('fr-icon-archive-line', 'fr-pr-1v')} />
                <b>Modalités d'échantillonnage</b>
              </div>
              {sampleProcedure.length > 0
                ? sampleProcedure.map(({ label, value }) => (
                    <div key={label} className={cx('fr-py-1v')}>
                      {label} : <b>{value}</b>
                    </div>
                  ))
                : 'Aucune modalité'}
            </div>
            <div className={cx('fr-col-3')}>
              <PrescriptionSubstances
                programmingPlan={
                  findPrescriptionPlan(programmingPlans, prescription) ??
                  programmingPlans[0]
                }
                prescription={prescription}
              />
            </div>
            <div className={cx('fr-col-3')}>
              <div className="d-flex-align-center">
                <span className={cx('fr-icon-file-line', 'fr-pr-1v')} />
                <b>Documents</b>
              </div>
              {technicalInstruction ? (
                <>
                  <div>Instruction technique</div>
                  <a
                    href={getDocumentDownloadURL(technicalInstruction.id, {
                      type: 'resource'
                    })}
                    target="_blank"
                    rel="noreferrer"
                    className={cx('fr-link')}
                  >
                    {technicalInstruction.name ?? technicalInstruction.filename}
                  </a>
                </>
              ) : (
                'Aucun document'
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default memo(ProgrammingPrescriptionRow);
