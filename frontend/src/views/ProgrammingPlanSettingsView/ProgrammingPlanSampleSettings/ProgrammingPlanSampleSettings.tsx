import Button from '@codegouvfr/react-dsfr/Button';
import { cx } from '@codegouvfr/react-dsfr/fr/cx';
import { createModal } from '@codegouvfr/react-dsfr/Modal';
import type { TagProps } from '@codegouvfr/react-dsfr/Tag';
import TagsGroup from '@codegouvfr/react-dsfr/TagsGroup';
import clsx from 'clsx';
import type { ProgrammingPlanEditionPhase } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanEditionPhase';
import {
  defaultProgrammingPlanSample,
  type ProgrammingPlanSampleCopySetting,
  ProgrammingPlanSampleMaxCount,
  type ProgrammingPlanSampleSetting
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import type { ProgrammingPlanSettings } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSettings';
import type { ProgrammingLevelSettingsForm } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSettingsForm';
import { SampleItemRecipientKindLabels } from 'maestro-shared/schema/Sample/SampleItemRecipientKind';
import { SubstanceKindLabels } from 'maestro-shared/schema/Substance/SubstanceKind';
import { useState } from 'react';
import type { UseForm } from 'src/hooks/useForm';
import { assert, type Equals } from 'tsafe';
import { useSettingInheritance } from '../ProgrammingPlanSettingInheritance/ProgrammingPlanSettingInheritance';
import { ProgrammingPlanSampleCopyModal } from './ProgrammingPlanSampleCopyModal';
import { ProgrammingPlanSampleProcedureSettings } from './ProgrammingPlanSampleProcedureSettings';
import './ProgrammingPlanSampleSettings.scss';
import {
  addProgrammingPlanSample,
  toggleSampleSubstanceKind,
  unassignedSubstanceKinds
} from './programmingPlanSamples';

const copyModal = createModal({
  id: 'programming-plan-sample-copy-modal',
  isOpenedByDefault: false
});

const recipientLabel = ({ recipientKinds }: ProgrammingPlanSampleCopySetting) =>
  recipientKinds
    .map((recipientKind, index) =>
      index === 0
        ? SampleItemRecipientKindLabels[recipientKind]
        : SampleItemRecipientKindLabels[recipientKind].toLowerCase()
    )
    .join(' ou ');

type EditedCopy = {
  sampleIndex: number;
  copyIndex: 1 | 2;
  copy: ProgrammingPlanSampleCopySetting;
};

type Props<T extends ProgrammingPlanSettings> = {
  settings: T;
  planSettings: ProgrammingPlanSettings | undefined;
  editionPhase: ProgrammingPlanEditionPhase;
  inputForm: UseForm<typeof ProgrammingLevelSettingsForm>;
  onChange: (settings: T) => void;
};

export const ProgrammingPlanSampleSettings = <
  T extends ProgrammingPlanSettings
>({
  settings,
  planSettings,
  editionPhase,
  inputForm,
  onChange,
  ..._rest
}: Props<T>) => {
  assert<Equals<keyof typeof _rest, never>>();

  const [editedCopy, setEditedCopy] = useState<EditedCopy>({
    sampleIndex: 0,
    copyIndex: 1,
    copy: defaultProgrammingPlanSample.copies[1]
  });

  const echantillons = settings.echantillons ?? [defaultProgrammingPlanSample];

  const [firstSubstanceKind, ...otherSubstanceKinds] = [
    ...(settings.substanceKinds ?? [])
  ].sort((a, b) =>
    SubstanceKindLabels[a].localeCompare(SubstanceKindLabels[b])
  );

  const changeechantillons = (echantillons: ProgrammingPlanSampleSetting[]) =>
    onChange({ ...settings, echantillons });

  const changeSample = (
    sampleIndex: number,
    sample: ProgrammingPlanSampleSetting
  ) =>
    changeechantillons(
      echantillons.map((current, index) =>
        index === sampleIndex ? sample : current
      )
    );

  const saveCopy = (copy: ProgrammingPlanSampleCopySetting) => {
    const sample = echantillons[editedCopy.sampleIndex];
    const copies: ProgrammingPlanSampleSetting['copies'] = [...sample.copies];
    copies[editedCopy.copyIndex] = copy;
    changeSample(editedCopy.sampleIndex, { ...sample, copies });
  };

  const inheritanceDisabledReason = planSettings
    ? settings.substanceKindsManaged
      ? 'Les analytes de ce sous-plan sont détachés du plan : ses échantillons le sont aussi.'
      : undefined
    : settings.substanceKindsManaged
      ? undefined
      : 'Paramétrez d’abord les analytes au niveau du plan.';

  const { disabled, isFieldVisible, lockButton, toggle, disabledReasonHint } =
    useSettingInheritance({
      settingKey: 'echantillons',
      label: 'Échantillons / Exemplaires',
      settings,
      planSettings,
      editionPhase,
      inheritanceDisabledReason,
      onChange
    });

  return (
    <>
      <div className="programming-plan-sample-settings">
        <div
          className={clsx(
            'programming-plan-sample-settings__header',
            'd-flex-align-center'
          )}
        >
          {lockButton}
          <span className={cx('fr-text--bold', 'fr-mb-0')}>
            1. Échantillons / Exemplaires
          </span>
          <div className="programming-plan-sample-settings__rule" />
          {toggle}
        </div>
        {disabledReasonHint}
        {isFieldVisible && (
          <>
            <div
              className={clsx('border-bottom', 'border-right', 'border-left')}
            >
              {echantillons.map((sample, sampleIndex) => (
                <div
                  key={`sample-${sampleIndex}`}
                  className={clsx('border-top', cx('fr-p-3w'))}
                  data-testid={`sample-${sampleIndex}`}
                >
                  <div
                    className={clsx(
                      'd-flex-row',
                      'd-flex-align-center',
                      cx('fr-mb-2w')
                    )}
                    style={{ gap: '1rem' }}
                  >
                    <span className={cx('fr-text--lg', 'fr-mb-0')}>
                      Échantillon {sampleIndex + 1}
                    </span>
                    <div className={cx('fr-ml-auto')}>
                      {firstSubstanceKind ? (
                        <TagsGroup
                          className={cx('fr-mb-0')}
                          smallTags={true}
                          tags={
                            [firstSubstanceKind, ...otherSubstanceKinds].map(
                              (substanceKind): TagProps => ({
                                children: SubstanceKindLabels[substanceKind],
                                pressed:
                                  sample.substanceKinds.includes(substanceKind),
                                nativeButtonProps: {
                                  disabled,
                                  onClick: () =>
                                    changeechantillons(
                                      toggleSampleSubstanceKind(
                                        echantillons,
                                        sampleIndex,
                                        substanceKind
                                      )
                                    )
                                }
                              })
                            ) as [TagProps, ...TagProps[]]
                          }
                        />
                      ) : (
                        <span className={cx('fr-text--sm', 'fr-mb-0')}>
                          Aucun analyte paramétré
                        </span>
                      )}
                    </div>
                    <Button
                      priority="secondary"
                      iconId="fr-icon-delete-line"
                      title={`Supprimer l’échantillon ${sampleIndex + 1}`}
                      style={{ flexShrink: 0 }}
                      disabled={disabled || echantillons.length === 1}
                      onClick={() =>
                        changeechantillons(
                          echantillons.filter(
                            (_, index) => index !== sampleIndex
                          )
                        )
                      }
                    />
                  </div>
                  <p className={cx('fr-mb-1w')}>
                    {sample.copies.length} exemplaires :
                  </p>
                  <div className="programming-plan-sample-settings__copies">
                    {sample.copies.map((copy, copyIndex) => (
                      <Button
                        key={`copy-${copyIndex}`}
                        priority="tertiary"
                        size="small"
                        disabled={disabled || copyIndex === 0}
                        title={`Modifier l’exemplaire ${copyIndex + 1} de l’échantillon ${sampleIndex + 1}`}
                        onClick={() => {
                          setEditedCopy({
                            sampleIndex,
                            copyIndex: copyIndex as EditedCopy['copyIndex'],
                            copy
                          });
                          copyModal.open();
                        }}
                      >
                        <b>{recipientLabel(copy)}</b>
                        <span className={cx('fr-ml-1v')}>
                          ({copy.required ? 'obligatoire' : 'optionnel'})
                        </span>
                      </Button>
                    ))}
                  </div>
                  {inputForm.hasIssue('echantillons', [
                    sampleIndex,
                    'substanceKinds'
                  ]) && (
                    <p className={cx('fr-error-text')}>
                      {inputForm.message('echantillons', [
                        sampleIndex,
                        'substanceKinds'
                      ])}
                    </p>
                  )}
                </div>
              ))}
              <div
                className={clsx(
                  'd-flex-justify-center',
                  'border-top',
                  cx('fr-p-3w')
                )}
              >
                <Button
                  priority="secondary"
                  iconId="fr-icon-add-line"
                  disabled={
                    disabled ||
                    echantillons.length >= ProgrammingPlanSampleMaxCount ||
                    !unassignedSubstanceKinds(
                      echantillons,
                      settings.substanceKinds ?? []
                    ).length
                  }
                  onClick={() =>
                    changeechantillons(addProgrammingPlanSample(echantillons))
                  }
                >
                  Ajouter un échantillon
                </Button>
              </div>
            </div>
            {inputForm.hasIssue('echantillons') && (
              <p className={cx('fr-error-text')}>
                {inputForm.message('echantillons')}
              </p>
            )}
          </>
        )}
      </div>
      <ProgrammingPlanSampleProcedureSettings
        settings={settings}
        planSettings={planSettings}
        editionPhase={editionPhase}
        inputForm={inputForm}
        onChange={onChange}
      />
      <ProgrammingPlanSampleCopyModal
        modal={copyModal}
        copyNumber={editedCopy.copyIndex + 1}
        copy={editedCopy.copy}
        onSave={saveCopy}
      />
    </>
  );
};
