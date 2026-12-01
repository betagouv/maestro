import { cx } from '@codegouvfr/react-dsfr/fr/cx';
import {
  Autocomplete,
  type AutocompleteRenderInputParams,
  Box
} from '@mui/material';
import clsx from 'clsx';
import { isNil, sortBy } from 'lodash-es';
import {
  getLaboratoryFullName,
  type Laboratory
} from 'maestro-shared/schema/Laboratory/Laboratory';
import type { ProgrammingSubPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import type { SubstanceKind } from 'maestro-shared/schema/Substance/SubstanceKind';
import { toArray } from 'maestro-shared/utils/utils';
import {
  type HTMLAttributes,
  type Key,
  type ReactNode,
  useContext
} from 'react';
import { ApiClientContext } from '../../services/apiClient';
import AppRequiredInput from '../_app/AppRequired/AppRequiredInput';
import './LaboratorySelect.scss';
import type { ProgrammingPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanId';

type CommonProps = {
  laboratoryId?: string | null;
  laboratoryIds?: string[];
  onSelect: (laboratoryId?: string) => void;
  readonly?: boolean;
  required?: boolean;
  state?: 'success' | 'error' | 'default';
  stateRelatedMessage?: ReactNode;
  hideLabel?: boolean;
  pending?: boolean;
  noOptionsMessage?: ReactNode;
};
type PureProps = CommonProps & {
  laboratories: Laboratory[];
};
type Props = CommonProps & {
  programmingPlanId: ProgrammingPlanId | undefined;
  programmingSubPlanId?: ProgrammingSubPlanId;
  programmingSubPlanIds?: ProgrammingSubPlanId[];
  substanceKinds?: SubstanceKind[];
};

const renderLaboratoryOption = (
  optionProps: HTMLAttributes<HTMLLIElement> & { key?: Key },
  option: Laboratory
) => {
  const { key, ...otherProps } = optionProps;
  return (
    <Box key={key} {...otherProps} component="li">
      <div>
        <div>
          <span className={cx('fr-text--bold')}>{option.shortName}</span> •{' '}
          {option.name}
        </div>
        <div className={cx('fr-text--sm', 'fr-m-0')}>
          {option.postalCode} {option.city}
        </div>
      </div>
    </Box>
  );
};

const renderLaboratoryInput =
  (required?: boolean, compact?: boolean, pending?: boolean) =>
  ({ slotProps }: AutocompleteRenderInputParams) => (
    <div ref={slotProps.input.ref}>
      <input
        {...slotProps.htmlInput}
        className={clsx(
          cx('fr-input', compact && ['fr-py-3v', 'fr-px-2w']),
          'laboratory-select-input',
          {
            'laboratory-select-input--pending': pending
          }
        )}
        type="text"
        placeholder="Rechercher un laboratoire"
        data-testid="laboratorySelect-input"
        required={required}
      />
    </div>
  );

export const LaboratorySelect = ({
  programmingPlanId,
  programmingSubPlanId,
  programmingSubPlanIds,
  substanceKinds,
  ...rest
}: Props) => {
  const apiClient = useContext(ApiClientContext);

  const { data: laboratories } = apiClient.useFindLaboratoriesQuery({
    programmingPlanIds: toArray(programmingPlanId),
    programmingSubPlanId,
    programmingSubPlanIds,
    substanceKinds
  });
  return <PureLaboratorySelect {...rest} laboratories={laboratories ?? []} />;
};

export const PureLaboratorySelect = ({
  laboratories,
  laboratoryId,
  laboratoryIds,
  onSelect,
  readonly,
  required,
  state,
  stateRelatedMessage,
  hideLabel,
  pending,
  noOptionsMessage
}: PureProps) => {
  const options = sortBy(laboratories ?? [], 'name').filter(
    (lab) => !laboratoryIds?.includes(lab.id)
  );

  const selectedLaboratory =
    laboratories?.find((lab) => lab.id === laboratoryId) ?? null;

  const hasNoOption = !isNil(laboratories) && options.length === 0;
  const isDisabled = readonly || (hasNoOption && !isNil(noOptionsMessage));

  return (
    <div
      className={cx(
        'fr-input-group',
        'fr-mb-0',
        hideLabel && ['fr-py-0', 'fr-px-2w'],
        (() => {
          switch (state) {
            case 'error':
              return 'fr-input-group--error';
            case 'success':
              return 'fr-input-group--valid';
            default:
              return undefined;
          }
        })()
      )}
    >
      {!hideLabel && (
        // biome-ignore lint/a11y/noLabelWithoutControl: libellé associé à l'input rendu par renderInput
        <label className={cx('fr-label')}>
          Laboratoire
          {required && <AppRequiredInput />}
        </label>
      )}
      <div className="fr-input-wrap fr-icon-search-line">
        <Autocomplete
          autoComplete
          includeInputInList
          blurOnSelect
          options={options}
          value={selectedLaboratory}
          getOptionLabel={getLaboratoryFullName}
          isOptionEqualToValue={(option, value) => option.id === value.id}
          disabled={isDisabled}
          renderOption={renderLaboratoryOption}
          onChange={(_, value) => onSelect(value?.id ?? undefined)}
          renderInput={renderLaboratoryInput(required, hideLabel, pending)}
          noOptionsText="Aucun laboratoire"
        />
      </div>
      {hasNoOption && !isNil(noOptionsMessage) && (
        <p className={cx('fr-hint-text', 'fr-mt-1w')}>{noOptionsMessage}</p>
      )}
      {state && state !== 'default' && (
        <p
          className={cx(state === 'error' ? 'fr-error-text' : 'fr-valid-text')}
        >
          {stateRelatedMessage}
        </p>
      )}
    </div>
  );
};
