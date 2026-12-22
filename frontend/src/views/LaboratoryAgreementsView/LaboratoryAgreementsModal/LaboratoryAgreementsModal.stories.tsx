import { createModal } from '@codegouvfr/react-dsfr/Modal';
import type { ProgrammingSubPlanId } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import { LaboratoryListFixture } from 'maestro-shared/test/laboratoryFixtures';
import { fn } from 'storybook/test';
import preview from '../../../../.storybook/preview';
import { LaboratoryAgreementDetailProvider } from '../../../components/LaboratoryAgreement/LaboratoryAgreementDetailModal/LaboratoryAgreementDetailContext';
import LaboratoryAgreementsModal, {
  type ModalInstance
} from './LaboratoryAgreementsModal';

const storyModal = createModal({
  id: 'agreements-modal-story',
  isOpenedByDefault: false
}) as ModalInstance;

const programmingSubPlanId = crypto.randomUUID() as ProgrammingSubPlanId;

const laboratories = LaboratoryListFixture;

const agreements = [
  {
    laboratoryId: laboratories[0].id,
    programmingSubPlanId,
    substanceKind: 'Mono' as const,
    referenceLaboratory: true,
    detectionAnalysis: true,
    confirmationAnalysis: false
  },
  {
    laboratoryId: laboratories[1].id,
    programmingSubPlanId,
    substanceKind: 'Mono' as const,
    referenceLaboratory: false,
    detectionAnalysis: true,
    confirmationAnalysis: true
  }
];

const meta = preview.meta({
  title: 'Views/LaboratoryAgreementsView/LaboratoryAgreementsModal',
  component: LaboratoryAgreementsModal,
  decorators: [
    (Story) => (
      <LaboratoryAgreementDetailProvider>
        <Story />
      </LaboratoryAgreementDetailProvider>
    )
  ],
  args: {
    modal: storyModal,
    laboratoryAgreementRowKeys: [
      {
        programmingSubPlanId,
        substanceKind: 'Mono' as const
      }
    ],
    agreements,
    laboratories,
    onSave: fn()
  }
});

export const Default = meta.story({
  play: async () => {
    storyModal.open();
  }
});
