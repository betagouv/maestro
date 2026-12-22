import { AppRouteLinks } from 'maestro-shared/schema/AppRouteLinks/AppRouteLinks';
import type {
  Matrix,
  MatrixKind
} from 'maestro-shared/schema/Matrix/MatrixReferential';
import { programmingPlanIdValidator } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanId';
import { defaultProgrammingPlanSample } from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting';
import type {
  ProgrammingPlanSettingsForm,
  ProgrammingSubPlanSettingsForm
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSettingsForm';
import {
  ProgrammingSubPlanId,
  type SachaContextSigle,
  subPlanLabel
} from 'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan';
import type { CommemoratifSigle } from 'maestro-shared/schema/SachaCommemoratif/SachaCommemoratif';
import type { SachaContext } from 'maestro-shared/schema/SachaContext/SachaContext';
import type { AdminFieldConfig } from 'maestro-shared/schema/SpecificData/FieldConfigInput';
import {
  SpecificDataFieldId,
  SpecificDataFieldOptionId
} from 'maestro-shared/schema/SpecificData/ProgrammingSubPlanFieldConfig';
import { genDocument } from 'maestro-shared/test/documentFixtures';
import { MatrixReferentialFixture } from 'maestro-shared/test/matrixFixtures';
import {
  genProgrammingPlan,
  genProgrammingPlanDomain,
  genProgrammingSubPlan,
  genSubPlanMatrices,
  NationalCoordinatorEmail,
  NationalCoordinatorId,
  NationalCoordinatorName
} from 'maestro-shared/test/programmingPlanFixtures';
import {
  genAuthUser,
  genUserListItem,
  NationalCoordinatorDaoaFixture
} from 'maestro-shared/test/userFixtures';
import { Route, Routes } from 'react-router';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import preview from '../../../../.storybook/preview';
import { getMockApi, type MockApi } from '../../../services/mockApiClient';
import { ProgrammingPlanView } from './ProgrammingPlanView';

const PPVPlanId = programmingPlanIdValidator.parse(
  'e0a9de3a-4f9a-4c0f-9a03-1f0dd4a3e6f1'
);
const uploadedDocumentId = '5a7c1e3b-9d2f-4b6a-8e0c-3f1d5b7a9c2e';
const CerealesSubPlanId = ProgrammingSubPlanId.parse(
  'b5f1a0c2-2d6e-4a15-9f4c-3c2b7d1e8a90'
);
const FruitsSubPlanId = ProgrammingSubPlanId.parse(
  '7c3d9e51-8b24-4f0a-bd63-1a5e4c9f2d78'
);
const AnimauxSubPlanId = ProgrammingSubPlanId.parse(
  '2f6b9e14-5c8a-4d2f-9e01-6b3a8f0c1d47'
);

const updateProgrammingPlanSettings = fn();
const updateProgrammingSubPlanSettings = fn();
const createDocumentUpload = fn(async () => ({
  documentId: uploadedDocumentId
}));
const deleteProgrammingPlan = fn();
const deleteProgrammingSubPlan = fn();
const createProgrammingSubPlan = fn(async () => ({ id: FruitsSubPlanId }));

const completionModal = (canvasElement: HTMLElement) =>
  canvasElement.querySelector(
    '#programming-plan-settings-completion-modal'
  ) as HTMLElement;

const confirmCompletion = async (canvasElement: HTMLElement) => {
  const modal = within(completionModal(canvasElement));
  await waitFor(() =>
    expect(modal.getByText('Terminer', { selector: 'button' })).toBeVisible()
  );
  await userEvent.click(modal.getByText('Terminer', { selector: 'button' }));
};

const discardUnsavedChanges = async (canvasElement: HTMLElement) => {
  const modal = within(
    canvasElement.querySelector('#unsaved-changes-modal') as HTMLElement
  );
  await waitFor(() =>
    expect(
      modal.getByText('Continuer quand même', { selector: 'button' })
    ).toBeVisible()
  );
  await userEvent.click(
    modal.getByText('Continuer quand même', { selector: 'button' })
  );
};

const genAdminField = (key: string, id: string): AdminFieldConfig => ({
  id: SpecificDataFieldId.parse(id),
  key,
  inputType: 'text',
  label: `Champ ${key}`,
  hintText: null,
  sachaCommemoratifSigle: null,
  options: []
});

const genAdminFieldWithOptions = (
  key: string,
  id: string,
  optionLabels: string[]
): AdminFieldConfig => ({
  ...genAdminField(key, id),
  inputType: 'select',
  options: optionLabels.map((label, index) => ({
    id: SpecificDataFieldOptionId.parse(`${id}-option-${index}`),
    value: label,
    label,
    order: index + 1,
    sachaCommemoratifValueSigle: null
  }))
});

const matriceField = genAdminField(
  'matrice',
  '0c0f6a41-7a3d-4d6e-9f21-5b9c4a1e2d33'
);
const quantiteField = genAdminField(
  'quantite',
  '4a1e2d33-0c0f-6a41-7a3d-4d6e9f215b9c'
);
const especeField = genAdminField(
  'espece',
  '9f215b9c-4a1e-2d33-0c0f-6a417a3d4d6e'
);
const stadeField = genAdminFieldWithOptions(
  'stade',
  '5b9c4a1e-2d33-0c0f-6a41-7a3d4d6e9f21',
  ['Récolte', 'Stockage', 'Expédition']
);

const cerealesSubPlan = genProgrammingSubPlan({
  id: CerealesSubPlanId,
  subPlanNumber: '101',
  stages: [{ stage: 'PRODUCTION_PRIMAIRE_VEGETALE', subStages: [] }],
  matrices: genSubPlanMatrices('A00GY' as MatrixKind),
  context: 'Control',
  settingsCompleted: false
});

const fruitsSubPlan = genProgrammingSubPlan({
  id: FruitsSubPlanId,
  subPlanNumber: '102',
  stages: [
    { stage: 'PRODUCTION_PRIMAIRE_VEGETALE', subStages: [] },
    { stage: 'TRANSFORMATION', subStages: [] }
  ],
  matrices: genSubPlanMatrices('A0DVX' as MatrixKind),
  context: 'Control',
  settingsCompleted: false
});

const animauxSubPlan = genProgrammingSubPlan({
  id: AnimauxSubPlanId,
  subPlanNumber: '103',
  stages: [{ stage: 'ELEVAGE', subStages: [] }],
  matrices: genSubPlanMatrices('A01SN' as MatrixKind),
  context: 'Control',
  settingsCompleted: true,
  sachaContextSigle: 'PR17_2026_PCRC_PBOV' as SachaContextSigle
});

const cerealesName = subPlanLabel(MatrixReferentialFixture, cerealesSubPlan);
const fruitsName = subPlanLabel(MatrixReferentialFixture, fruitsSubPlan);
const animauxName = subPlanLabel(MatrixReferentialFixture, animauxSubPlan);

const subPlanSettings: Record<string, ProgrammingSubPlanSettingsForm> = {
  [CerealesSubPlanId]: {
    stages: [{ stage: 'PRODUCTION_PRIMAIRE_VEGETALE', subStages: [] }],
    stagesManaged: true,
    substanceKinds: ['Mono'],
    substanceKindsManaged: true,
    echantillons: [
      { ...defaultProgrammingPlanSample, substanceKinds: ['Mono'] }
    ],
    echantillonsManaged: true,
    settingsCompleted: false,
    matrices: genSubPlanMatrices('A00GY' as MatrixKind),
    matricesManaged: true,
    context: 'Control',
    contextManaged: true,
    programmingInstruction: null,
    programmingInstructionManaged: true,
    notes: null,
    notesManaged: true,
    monoSubstances: null,
    monoSubstancesManaged: true,
    multiSubstances: null,
    multiSubstancesManaged: true,
    sampleProcedure: null,
    sampleProcedureManaged: true,
    delegated: false,
    delegatedManaged: true,
    fields: [matriceField, quantiteField].map(({ id }) => ({
      fieldId: id,
      required: false,
      optionIds: [],
      inheritance: 'Own',
      managedAtPlanLevel: false
    }))
  },
  [FruitsSubPlanId]: {
    stages: [{ stage: 'TRANSFORMATION', subStages: [] }],
    stagesManaged: false,
    substanceKinds: ['Mono'],
    substanceKindsManaged: true,
    echantillons: null,
    echantillonsManaged: true,
    settingsCompleted: false,
    matrices: genSubPlanMatrices('A0DVX' as MatrixKind),
    matricesManaged: true,
    context: 'Control',
    contextManaged: true,
    programmingInstruction: null,
    programmingInstructionManaged: true,
    notes: null,
    notesManaged: true,
    monoSubstances: null,
    monoSubstancesManaged: true,
    multiSubstances: null,
    multiSubstancesManaged: true,
    sampleProcedure: null,
    sampleProcedureManaged: true,
    delegated: false,
    delegatedManaged: true,
    fields: []
  },
  [AnimauxSubPlanId]: {
    stages: [{ stage: 'ELEVAGE', subStages: [] }],
    stagesManaged: false,
    substanceKinds: ['Mono'],
    substanceKindsManaged: true,
    echantillons: [
      { ...defaultProgrammingPlanSample, substanceKinds: ['Mono'] }
    ],
    echantillonsManaged: true,
    settingsCompleted: true,
    matrices: genSubPlanMatrices('A00GY' as MatrixKind),
    matricesManaged: true,
    context: 'Control',
    contextManaged: true,
    programmingInstruction: null,
    programmingInstructionManaged: true,
    notes: null,
    notesManaged: true,
    monoSubstances: null,
    monoSubstancesManaged: true,
    multiSubstances: null,
    multiSubstancesManaged: true,
    sampleProcedure: null,
    sampleProcedureManaged: true,
    delegated: false,
    delegatedManaged: true,
    fields: [
      {
        fieldId: especeField.id,
        required: true,
        optionIds: [],
        inheritance: 'Inherited',
        managedAtPlanLevel: true
      }
    ]
  }
};

const nationalCoordinator = {
  id: NationalCoordinatorId,
  name: NationalCoordinatorName,
  email: NationalCoordinatorEmail
};

const otherNationalCoordinator = {
  id: NationalCoordinatorDaoaFixture.id,
  name: NationalCoordinatorDaoaFixture.name,
  email: NationalCoordinatorDaoaFixture.email
};

const neverLoggedNationalCoordinator = {
  id: '16161616-1616-1616-1616-161616161616',
  name: null,
  email: 'nouvelle.coordination@example.net'
};

const planSettings: ProgrammingPlanSettingsForm = {
  stages: [{ stage: 'TRANSFORMATION', subStages: [] }],
  stagesManaged: true,
  substanceKinds: null,
  substanceKindsManaged: false,
  echantillons: null,
  echantillonsManaged: false,
  matrices: null,
  matricesManaged: false,
  context: null,
  contextManaged: false,
  programmingInstruction: null,
  programmingInstructionManaged: false,
  notes: null,
  notesManaged: false,
  monoSubstances: null,
  monoSubstancesManaged: false,
  multiSubstances: null,
  multiSubstancesManaged: false,
  sampleProcedure: null,
  sampleProcedureManaged: false,
  delegated: null,
  delegatedManaged: false,
  settingsCompleted: false,
  nationalCoordinators: [nationalCoordinator],
  technicalInstruction: null,
  fields: [{ fieldId: especeField.id, required: true, optionIds: [] }]
};

const pesticide2026 = genProgrammingPlanDomain({
  label: 'Résidus de pesticides',
  year: 2026
});

const technicalInstruction = genDocument({
  kind: 'TechnicalInstruction',
  name: 'Instruction technique 2026',
  filename: 'it-2026.pdf'
});

const ppvPlan = genProgrammingPlan({
  id: PPVPlanId,
  year: 2026,
  domainId: pesticide2026.id,
  title: 'Production primaire végétale',
  settingsCompleted: false,
  subPlans: [fruitsSubPlan, cerealesSubPlan, animauxSubPlan],
  launchedAt: null,
  launchedBy: null,
  nationalStatus: { status: 'InProgress' }
});

const bovinSachaContext: SachaContext = {
  sigle: 'PR17_2026_PCRC_PBOV' as SachaContextSigle,
  libelle: 'Plan de contrôle résidus chimiques bovin',
  commemoratifs: []
};

const sachaContextPlaceholder = 'Rechercher un contexte d’intervention';

const mockApiConf: Partial<MockApi> = {
  useFindSachaContextsQuery: { data: [bovinSachaContext] },
  useUpdateProgrammingPlanSettingsMutation: [updateProgrammingPlanSettings, {}],
  useCreateDocumentUploadMutation: [createDocumentUpload, {}],
  useFindResourcesQuery: {
    data: [
      technicalInstruction,
      genDocument({ kind: 'RegulationResourceDocument', name: 'Règlement' })
    ]
  },
  useFindProgrammingPlanSettingsQuery: { data: planSettings },
  useUpdateProgrammingSubPlanSettingsMutation: [
    updateProgrammingSubPlanSettings,
    {}
  ],
  useFindProgrammingSubPlanSettingsQuery: ({
    programmingSubPlanId
  }: {
    programmingSubPlanId: string;
  }) => ({ data: subPlanSettings[programmingSubPlanId] }),
  useFindAllFieldConfigsQuery: {
    data: [matriceField, quantiteField, especeField, stadeField]
  },
  useFindProgrammingPlanDomainsQuery: { data: [pesticide2026] },
  useFindUsersQuery: {
    data: [
      nationalCoordinator,
      otherNationalCoordinator,
      neverLoggedNationalCoordinator
    ].map((user) =>
      genUserListItem({ ...user, roles: ['NationalCoordinator'] })
    )
  },
  useFindProgrammingPlansQuery: {
    data: [
      ppvPlan,
      genProgrammingPlan({
        year: 2026,
        domainId: pesticide2026.id,
        title: 'Transformation végétale'
      })
    ]
  }
};

const meta = preview.meta({
  title: 'Views/ProgrammingPlanSettingsView/ProgrammingPlanView',
  component: ProgrammingPlanView,
  parameters: {
    preloadedState: {
      auth: { authUser: genAuthUser({ userRole: 'AdministratorMaestro' }) }
    },
    apiClient: getMockApi(mockApiConf),
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsPlanRoute.link(PPVPlanId)
    ]
  },
  decorators: [
    (Story) => (
      <Routes>
        <Route
          path={AppRouteLinks.ProgrammingPlanSettingsPlanRoute.path}
          element={<Story />}
        />
        <Route
          path={AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.path}
          element={<Story />}
        />
      </Routes>
    )
  ]
});

export const Default = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.getByRole('textbox', { name: 'Nom du plan' })
    ).toHaveValue('Production primaire végétale');

    await expect(canvas.getByText('Tous les domaines')).toHaveAttribute(
      'href',
      '/parametrage-des-plans?year=2026'
    );
    await expect(canvas.getByText('Résidus de pesticides')).toHaveAttribute(
      'href',
      `/parametrage-des-plans/domaines/${pesticide2026.id}`
    );

    await expect(canvas.getByText('2026')).toBeInTheDocument();
    await expect(
      canvas.queryByRole('button', { name: '2026' })
    ).not.toBeInTheDocument();
    await expect(
      canvas.queryByText('Transformation végétale')
    ).not.toBeInTheDocument();

    // Le bouton retour ramène au domaine
    await expect(canvas.getByTitle('Revenir au domaine')).toHaveAttribute(
      'href',
      `/parametrage-des-plans/domaines/${pesticide2026.id}`
    );

    await expect(
      canvas.getByRole('tab', { name: 'Paramétrage global' })
    ).toBeInTheDocument();
    await expect(
      canvas.getByText('Transformation', { selector: '.fr-tag' })
    ).toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('tab', { name: 'Formulaire préleveur' })
    );
    await expect(canvas.getByText('Champ espece')).toBeInTheDocument();
  }
});

export const PlanSave = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    await checkStages(canvasElement, 'Élevage');

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        stages: [
          { stage: 'TRANSFORMATION', subStages: [] },
          { stage: 'ELEVAGE', subStages: [] }
        ]
      })
    );
  }
});

export const PlanSaveBlockedByCompletedSubPlan = meta.story({
  parameters: {
    apiClient: getMockApi({
      ...mockApiConf,
      useFindProgrammingPlansQuery: {
        data: [
          genProgrammingPlan({
            id: PPVPlanId,
            year: 2026,
            domainId: pesticide2026.id,
            title: 'Production primaire végétale',
            settingsCompleted: false,
            launchedAt: null,
            launchedBy: null,
            nationalStatus: { status: 'InProgress' },
            subPlans: [
              genProgrammingSubPlan({
                ...animauxSubPlan,
                stages: [{ stage: 'TRANSFORMATION', subStages: [] }],
                stagesManaged: false
              })
            ]
          })
        ]
      }
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    await userEvent.click(
      canvas.getByText('Transformation', { selector: '.fr-tag' })
    );
    await userEvent.click(canvas.getByRole('tab', { name: 'Échantillons' }));
    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(
        canvas.getByRole('tab', { name: 'Paramétrage global' })
      ).toHaveAttribute('aria-selected', 'true')
    );
    await expect(
      canvas.getByText(
        'Ne peut pas être vide : les sous-plans terminés 103 l’utilisent.'
      )
    ).toBeInTheDocument();
    await expect(updateProgrammingPlanSettings).not.toHaveBeenCalled();
  }
});

export const SubPlanList = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByText('3 sous-plans')).toBeInTheDocument();

    const subPlans = within(
      canvas.getByRole('list', { name: 'Liste des sous-plans' })
    ).getAllByRole('listitem');
    await expect(subPlans[0]).toHaveTextContent(`101 - ${cerealesName}`);
    await expect(subPlans[1]).toHaveTextContent(`102 - ${fruitsName}`);
    await expect(subPlans[2]).toHaveTextContent(`103 - ${animauxName}`);

    await expect(canvas.getAllByTitle('Paramétrage terminé')).toHaveLength(1);
    await expect(
      within(subPlans[2]).getByTitle('Paramétrage terminé')
    ).toBeInTheDocument();

    // La recherche filtre la liste
    await userEvent.type(
      canvas.getByRole('searchbox', { name: 'Rechercher un sous-plan' }),
      'abricots'
    );
    await expect(canvas.getByText(`102 - ${fruitsName}`)).toBeInTheDocument();
    await expect(
      canvas.queryByText(`101 - ${cerealesName}`)
    ).not.toBeInTheDocument();
  }
});

export const SubPlan = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.getByRole('textbox', { name: /N° du sous-plan/ })
    ).toHaveValue('101');
    await expect(
      canvas.getByRole('heading', { name: cerealesName })
    ).toBeInTheDocument();

    await expect(
      canvas.getByRole('link', { name: 'Production primaire végétale' })
    ).toHaveAttribute('href', `/parametrage-des-plans/plans/${PPVPlanId}`);
    await expect(canvas.getByTitle('Revenir au plan')).toHaveAttribute(
      'href',
      `/parametrage-des-plans/plans/${PPVPlanId}`
    );

    await expect(
      canvas.getByRole('link', { current: 'page' })
    ).toHaveTextContent(`101 - ${cerealesName}`);

    await expect(
      canvas.getByRole('tab', { name: 'Paramétrage global' })
    ).toBeInTheDocument();
    await expect(
      canvas.getByText('Production primaire végétale', {
        selector: '.fr-tag'
      })
    ).toBeInTheDocument();
    await expect(
      canvas.queryByText('Transformation', { selector: '.fr-tag' })
    ).not.toBeInTheDocument();

    await expect(
      canvas.getByRole('button', { name: 'Réinitialiser les modifications' })
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    ).toBeInTheDocument();

    await expect(
      canvas.getByRole('button', { name: 'Réinitialiser les modifications' })
    ).toBeDisabled();

    await checkStages(canvasElement, 'Élevage');
    await expect(
      canvas.getByText('Élevage', { selector: '.fr-tag' })
    ).toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Réinitialiser les modifications' })
    );
    await expect(
      canvas.queryByText('Élevage', { selector: '.fr-tag' })
    ).not.toBeInTheDocument();
    await expect(
      canvas.getByText('Production primaire végétale', {
        selector: '.fr-tag'
      })
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole('button', { name: 'Réinitialiser les modifications' })
    ).toBeDisabled();
  }
});

export const SubPlanSave = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await checkStages(canvasElement, 'Élevage');

    for (const [buttonLabel, settingsCompleted] of [
      ['Enregistrer en brouillon', false],
      ['Enregistrer et terminer', true]
    ] as const) {
      updateProgrammingSubPlanSettings.mockClear();

      await userEvent.click(canvas.getByRole('button', { name: buttonLabel }));

      if (settingsCompleted) {
        await confirmCompletion(canvasElement);
      }

      await waitFor(() =>
        expect(updateProgrammingSubPlanSettings).toHaveBeenCalledWith({
          programmingPlanId: PPVPlanId,
          programmingSubPlanId: CerealesSubPlanId,
          ...subPlanSettings[CerealesSubPlanId],
          stages: [
            { stage: 'PRODUCTION_PRIMAIRE_VEGETALE', subStages: [] },
            { stage: 'ELEVAGE', subStages: [] }
          ],
          settingsCompleted
        })
      );
    }
  }
});

export const SubPlanNumberSave = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    const subPlanNumber = canvas.getByRole('textbox', {
      name: /N° du sous-plan/
    });
    await userEvent.clear(subPlanNumber);
    await userEvent.type(subPlanNumber, '109');

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(updateProgrammingSubPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        programmingSubPlanId: CerealesSubPlanId,
        ...subPlanSettings[CerealesSubPlanId],
        subPlanNumber: '109',
        settingsCompleted: false
      })
    );
  }
});

export const SubPlanNumberAlreadyUsed = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    const subPlanNumber = canvas.getByRole('textbox', {
      name: /N° du sous-plan/
    });
    await userEvent.clear(subPlanNumber);
    await userEvent.type(subPlanNumber, '102');

    await userEvent.click(canvas.getByRole('tab', { name: 'Analyses' }));
    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await expect(
      await canvas.findByRole('textbox', { name: /N° du sous-plan/ })
    ).toHaveValue('102');
    await expect(
      canvas.getByText(
        'Ce code est déjà utilisé par un autre sous-plan de l’année.'
      )
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole('tab', { name: 'Paramétrage global' })
    ).toHaveAttribute('aria-selected', 'true');
    await expect(updateProgrammingSubPlanSettings).not.toHaveBeenCalled();
  }
});

export const SubPlanNumberDisabledForCoordinator = meta.story({
  parameters: {
    preloadedState: {
      auth: {
        authUser: genAuthUser({
          userRole: 'NationalCoordinator',
          id: nationalCoordinator.id
        })
      }
    },
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.getByRole('heading', { name: cerealesName })
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole('textbox', { name: /N° du sous-plan/ })
    ).toBeDisabled();
    await expect(
      canvas.queryByPlaceholderText(sachaContextPlaceholder)
    ).not.toBeInTheDocument();
  }
});

export const SachaContextSigleSave = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await userEvent.type(
      canvas.getByPlaceholderText(sachaContextPlaceholder),
      'PCRC'
    );
    await userEvent.click(
      await within(canvasElement.ownerDocument.body).findByRole('option', {
        name: /PR17_2026_PCRC_PBOV/
      })
    );

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(updateProgrammingSubPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        programmingSubPlanId: CerealesSubPlanId,
        ...subPlanSettings[CerealesSubPlanId],
        sachaContextSigle: 'PR17_2026_PCRC_PBOV',
        settingsCompleted: false
      })
    );
  }
});

export const SachaContextSigleDisabledForCoordinator = meta.story({
  parameters: {
    preloadedState: {
      auth: {
        authUser: genAuthUser({
          userRole: 'NationalCoordinator',
          id: nationalCoordinator.id
        })
      }
    },
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        AnimauxSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const sachaContextSigle = await canvas.findByPlaceholderText(
      sachaContextPlaceholder
    );
    await expect(sachaContextSigle).toHaveValue(
      'PR17_2026_PCRC_PBOV — Plan de contrôle résidus chimiques bovin'
    );
    await expect(sachaContextSigle).toBeDisabled();
  }
});

export const SachaContextFrozen = meta.story({
  parameters: {
    apiClient: getMockApi({
      ...mockApiConf,
      useFindSachaContextsQuery: { data: [] }
    }),
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        AnimauxSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      await canvas.findByPlaceholderText(sachaContextPlaceholder)
    ).toHaveValue('PR17_2026_PCRC_PBOV (gelé)');
  }
});

export const SachaContextRequiresField = meta.story({
  parameters: {
    apiClient: getMockApi({
      ...mockApiConf,
      useFindSachaContextsQuery: {
        data: [
          {
            ...bovinSachaContext,
            commemoratifs: [
              { sigle: 'ESPPVO' as CommemoratifSigle, level: 'Sample' }
            ]
          }
        ]
      },
      useFindAllFieldConfigsQuery: {
        data: [
          matriceField,
          quantiteField,
          {
            ...especeField,
            sachaCommemoratifSigle: 'ESPPVO' as CommemoratifSigle
          }
        ]
      }
    }),
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await userEvent.type(
      canvas.getByPlaceholderText(sachaContextPlaceholder),
      'PCRC'
    );
    await userEvent.click(
      await within(canvasElement.ownerDocument.body).findByRole('option', {
        name: /PR17_2026_PCRC_PBOV/
      })
    );
    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    );

    await expect(
      await canvas.findByText(
        'Le contexte d’intervention SIGAL PR17_2026_PCRC_PBOV demande le descripteur « Champ espece ».'
      )
    ).toBeVisible();
    await expect(updateProgrammingSubPlanSettings).not.toHaveBeenCalled();
  }
});

export const SubPlanCompletionCancelled = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    );

    const modal = within(completionModal(canvasElement));
    await waitFor(() =>
      expect(modal.getByText('Annuler', { selector: 'button' })).toBeVisible()
    );
    await userEvent.click(modal.getByText('Annuler', { selector: 'button' }));

    await waitFor(() =>
      expect(completionModal(canvasElement)).not.toBeVisible()
    );
    await expect(updateProgrammingSubPlanSettings).not.toHaveBeenCalled();
  }
});

const checkStages = async (
  canvasElement: HTMLElement,
  ...stageNames: string[]
) => {
  const canvas = within(canvasElement);
  const modal = within(
    canvasElement.ownerDocument.getElementById(
      'programming-sub-plan-stage-selection-modal'
    ) as HTMLElement
  );

  await userEvent.click(
    canvas.queryByRole('button', { name: 'Ajouter stade(s) de prélèvement' }) ??
      canvas.getByRole('button', {
        name: 'Modifier les stades de prélèvement'
      })
  );
  await waitFor(() =>
    expect(modal.getByLabelText('Rechercher un stade')).toBeVisible()
  );
  for (const name of stageNames) {
    await userEvent.click(modal.getByRole('checkbox', { name }));
  }
  await userEvent.click(modal.getByRole('button', { name: 'Enregistrer' }));
  await waitFor(() =>
    expect(
      modal.queryByRole('button', { name: 'Enregistrer' })
    ).not.toBeInTheDocument()
  );
};

const touchWithStagesError = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);

  await userEvent.click(
    canvas.getByRole('button', { name: 'Production primaire végétale' })
  );
  await userEvent.click(
    canvas.getByRole('button', { name: 'Enregistrer et terminer' })
  );
  await waitFor(() =>
    expect(
      canvas.getByText('Veuillez renseigner au moins un stade de prélèvement.')
    ).toBeInTheDocument()
  );

  await checkStages(canvasElement, 'Élevage');
  await waitFor(() =>
    expect(
      canvas.queryByText(
        'Veuillez renseigner au moins un stade de prélèvement.'
      )
    ).not.toBeInTheDocument()
  );
  await expect(
    canvasElement.querySelector('.fr-select-group--valid')
  ).toBeInTheDocument();
};

export const SubPlanSaveResetsFormState = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await touchWithStagesError(canvasElement);

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    );
    await confirmCompletion(canvasElement);

    await waitFor(() =>
      expect(
        canvasElement.querySelector('.fr-select-group--valid')
      ).not.toBeInTheDocument()
    );
  }
});

export const SubPlanSaveError = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ],
    apiClient: getMockApi({
      ...mockApiConf,
      useUpdateProgrammingSubPlanSettingsMutation: [
        fn(async () => {
          throw new Error('Erreur serveur');
        }),
        { isError: true }
      ]
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await touchWithStagesError(canvasElement);

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    );
    await confirmCompletion(canvasElement);

    await userEvent.click(canvas.getByRole('button', { name: 'Élevage' }));

    await waitFor(() =>
      expect(
        canvas.getByText(
          'Veuillez renseigner au moins un stade de prélèvement.'
        )
      ).toBeInTheDocument()
    );
  }
});

export const SubPlanCompleted = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        AnimauxSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await expect(
      canvas.queryByRole('button', { name: 'Enregistrer' })
    ).not.toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('tab', { name: 'Formulaire préleveur' })
    );
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Hérité du plan' })
    );

    await expect(
      canvas.queryByRole('button', { name: 'Enregistrer en brouillon' })
    ).not.toBeInTheDocument();
    await expect(
      canvas.queryByRole('button', { name: 'Enregistrer et terminer' })
    ).not.toBeInTheDocument();

    await userEvent.click(canvas.getByRole('button', { name: 'Enregistrer' }));

    await waitFor(() =>
      expect(updateProgrammingSubPlanSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          programmingSubPlanId: AnimauxSubPlanId,
          settingsCompleted: true
        })
      )
    );
    await expect(completionModal(canvasElement)).not.toBeVisible();
  }
});

export const SubPlanIncompleteCannotComplete = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Production primaire végétale' })
    );

    await userEvent.click(
      canvas.getByRole('tab', { name: 'Formulaire préleveur' })
    );
    await expect(
      canvas.getByRole('tab', { name: 'Formulaire préleveur' })
    ).toHaveAttribute('aria-selected', 'true');

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    );

    await waitFor(() =>
      expect(
        canvas.getByRole('tab', { name: 'Paramétrage global' })
      ).toHaveAttribute('aria-selected', 'true')
    );
    await expect(
      canvas.getByText('Veuillez renseigner au moins un stade de prélèvement.')
    ).toBeInTheDocument();
    await expect(completionModal(canvasElement)).not.toBeVisible();
    await expect(updateProgrammingSubPlanSettings).not.toHaveBeenCalled();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(updateProgrammingSubPlanSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          programmingSubPlanId: CerealesSubPlanId,
          stages: null,
          settingsCompleted: false
        })
      )
    );
  }
});

export const SubPlanWithoutMatricesCannotComplete = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await userEvent.click(
      await canvas.findByRole('button', { name: 'Aulx et échalotes' })
    );
    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    );

    await expect(
      await canvas.findByText(
        'Veuillez renseigner au moins une catégorie de matrice.'
      )
    ).toBeInTheDocument();
    await expect(completionModal(canvasElement)).not.toBeVisible();
    await expect(updateProgrammingSubPlanSettings).not.toHaveBeenCalled();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(updateProgrammingSubPlanSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          programmingSubPlanId: CerealesSubPlanId,
          matrices: null,
          settingsCompleted: false
        })
      )
    );
  }
});

export const SubPlanErrorsClearedOnNavigation = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.click(
      canvas.getByRole('button', { name: 'Production primaire végétale' })
    );
    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    );
    await expect(
      await canvas.findByText(
        'Veuillez renseigner au moins un stade de prélèvement.'
      )
    ).toBeInTheDocument();

    await userEvent.click(canvas.getByText(`102 - ${fruitsName}`));
    await discardUnsavedChanges(canvasElement);
    await expect(
      await canvas.findByRole('heading', { name: fruitsName })
    ).toBeInTheDocument();
    await userEvent.click(canvas.getByRole('tab', { name: 'Échantillons' }));

    await expect(
      canvas.queryByText('Veuillez configurer au moins un échantillon.')
    ).not.toBeInTheDocument();
  }
});

export const SubPlanSamplerForm = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await userEvent.click(
      canvas.getByRole('tab', { name: 'Formulaire préleveur' })
    );

    const iconButtons = (title: string) => canvas.getAllByTitle(title);
    const inModal = (id: string) =>
      within(canvasElement.querySelector(`#${id}`) as HTMLElement);
    const fieldCount = () => iconButtons('Monter').length;

    await expect(canvas.getByText('Champ matrice')).toBeInTheDocument();
    await expect(fieldCount()).toBe(2);
    await expect(
      canvas.getByRole('button', { name: 'Réinitialiser les modifications' })
    ).toBeDisabled();

    await userEvent.click(
      canvas.getByText('Ajouter un descripteur', { selector: 'button' })
    );
    await waitFor(() =>
      expect(
        inModal('sampler-form-add-field-modal').getByLabelText(/^Descripteur/)
      ).toBeVisible()
    );
    await userEvent.type(
      inModal('sampler-form-add-field-modal').getByLabelText(/^Descripteur/),
      'esp'
    );
    await userEvent.click(
      await screen.findByRole('option', { name: /espece/ })
    );
    await userEvent.click(
      inModal('sampler-form-add-field-modal').getByText('Ajouter', {
        selector: 'button'
      })
    );
    await waitFor(() => expect(fieldCount()).toBe(3));
    await expect(updateProgrammingSubPlanSettings).not.toHaveBeenCalled();

    await userEvent.click(iconButtons('Monter')[1]);
    await expect(canvas.getByText('Champ quantite')).toBeInTheDocument();

    await userEvent.click(iconButtons('Retirer')[2]);
    await waitFor(() =>
      expect(canvas.queryByText('Champ espece')).not.toBeInTheDocument()
    );

    await expect(updateProgrammingSubPlanSettings).not.toHaveBeenCalled();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(updateProgrammingSubPlanSettings).toHaveBeenCalledTimes(1)
    );
    await expect(updateProgrammingSubPlanSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        programmingPlanId: PPVPlanId,
        programmingSubPlanId: CerealesSubPlanId,
        stages: [{ stage: 'PRODUCTION_PRIMAIRE_VEGETALE', subStages: [] }],
        stagesManaged: true,
        settingsCompleted: false,
        fields: [quantiteField, matriceField].map(({ id }) => ({
          fieldId: id,
          required: false,
          optionIds: [],
          inheritance: 'Own',
          managedAtPlanLevel: false
        }))
      })
    );
  }
});

export const SubPlanSamplerFormAddFieldChecksAllOptions = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await userEvent.click(
      canvas.getByRole('tab', { name: 'Formulaire préleveur' })
    );

    await userEvent.click(
      canvas.getByText('Ajouter un descripteur', { selector: 'button' })
    );
    const addModal = within(
      canvasElement.querySelector(
        '#sampler-form-add-field-modal'
      ) as HTMLElement
    );
    await waitFor(() =>
      expect(addModal.getByLabelText(/^Descripteur/)).toBeVisible()
    );
    await userEvent.type(addModal.getByLabelText(/^Descripteur/), 'stade');
    await userEvent.click(await screen.findByRole('option', { name: /stade/ }));
    await userEvent.click(
      addModal.getByText('Ajouter', { selector: 'button' })
    );

    await waitFor(() =>
      expect(
        canvas.getByText('Champ stade', { selector: 'p' })
      ).toBeInTheDocument()
    );
    for (const option of stadeField.options) {
      await expect(canvas.getByLabelText(option.label)).toBeChecked();
    }

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(updateProgrammingSubPlanSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          fields: expect.arrayContaining([
            {
              fieldId: stadeField.id,
              required: false,
              optionIds: stadeField.options.map(({ id }) => id),
              inheritance: 'Own',
              managedAtPlanLevel: false
            }
          ])
        })
      )
    );
  }
});

export const PlanStagesSwitch = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    const managedSwitch = canvas.getByTitle(
      'Paramétrer « Stade(s) de prélèvement » au niveau du plan'
    );
    const stages = () =>
      canvas.queryByRole('button', {
        name: 'Modifier les stades de prélèvement'
      });

    await expect(managedSwitch).toBeChecked();
    await expect(stages()).toBeInTheDocument();

    await userEvent.click(managedSwitch);
    await waitFor(() => expect(stages()).not.toBeInTheDocument());
    await expect(
      canvas.getByText('Stade(s) de prélèvement', { selector: '.fr-label' })
    ).toBeInTheDocument();
    await expect(managedSwitch).not.toBeChecked();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );
    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        stagesManaged: false
      })
    );
  }
});

export const PlanSubstanceKindsSwitch = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    const managedSwitch = canvas.getByTitle(
      'Paramétrer « Analyte(s) » au niveau du plan'
    );

    await expect(managedSwitch).not.toBeChecked();
    await expect(
      canvas.queryByRole('combobox', { name: /Analyte\(s\)/ })
    ).not.toBeInTheDocument();

    await userEvent.click(managedSwitch);
    const substanceKindsSelect = await canvas.findByRole('combobox', {
      name: /Analyte\(s\)/
    });
    await userEvent.selectOptions(substanceKindsSelect, 'Mono');
    await userEvent.selectOptions(substanceKindsSelect, 'Multi');

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );
    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        substanceKinds: ['Mono', 'Multi'],
        substanceKindsManaged: true
      })
    );
  }
});

export const PlanContext = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    const managedSwitch = canvas.getByTitle(
      'Paramétrer « Contexte » au niveau du plan'
    );

    await expect(managedSwitch).not.toBeChecked();
    await expect(
      canvas.queryByRole('combobox', { name: /Contexte/ })
    ).not.toBeInTheDocument();

    await userEvent.click(managedSwitch);
    await userEvent.selectOptions(
      await canvas.findByRole('combobox', { name: /Contexte/ }),
      'Surveillance'
    );

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );
    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        context: 'Surveillance',
        contextManaged: true
      })
    );
  }
});

export const PlanDelegated = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    const managedSwitch = canvas.getByTitle(
      'Paramétrer « Délégation » au niveau du plan'
    );

    await expect(managedSwitch).not.toBeChecked();
    await expect(
      canvas.queryByRole('radio', { name: 'Délégué' })
    ).not.toBeInTheDocument();

    await userEvent.click(managedSwitch);
    const delegatedRadio = await canvas.findByRole('radio', {
      name: 'Délégué'
    });
    await expect(delegatedRadio).not.toBeChecked();
    await expect(
      canvas.getByRole('radio', { name: 'Non délégué' })
    ).not.toBeChecked();
    await expect(
      canvas.getByText(
        'Pour les départements hors hexagone (Corse / DROM), tous les plans sont considérés comme « non délégués »'
      )
    ).toBeInTheDocument();

    await userEvent.click(delegatedRadio);

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );
    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        delegated: true,
        delegatedManaged: true
      })
    );
  }
});

export const PlanProgrammingInstruction = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    const managedSwitch = canvas.getByTitle(
      'Paramétrer « Clé de répartition conseillée » au niveau du plan'
    );

    await expect(managedSwitch).not.toBeChecked();
    await expect(
      canvas.queryByRole('textbox', { name: /Clé de répartition conseillée/ })
    ).not.toBeInTheDocument();

    await userEvent.click(managedSwitch);
    await userEvent.type(
      await canvas.findByRole('textbox', {
        name: /Clé de répartition conseillée/
      }),
      'Au prorata de la population'
    );

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );
    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        programmingInstruction: 'Au prorata de la population',
        programmingInstructionManaged: true
      })
    );
  }
});

export const PlanNotes = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    const managedSwitch = canvas.getByTitle(
      'Paramétrer « Note additionnelle » au niveau du plan'
    );

    await expect(managedSwitch).not.toBeChecked();
    await expect(
      canvas.queryByRole('textbox', { name: /Note additionnelle/ })
    ).not.toBeInTheDocument();

    await userEvent.click(managedSwitch);
    await userEvent.type(
      await canvas.findByRole('textbox', { name: /Note additionnelle/ }),
      'Prélever hors période de traitement'
    );

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );
    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        notes: 'Prélever hors période de traitement',
        notesManaged: true
      })
    );
  }
});

export const PlanSampleProcedure = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    await userEvent.click(canvas.getByRole('tab', { name: 'Échantillons' }));
    const managedSwitch = await canvas.findByTitle(
      'Paramétrer « Modalités d’échantillonnage » au niveau du plan'
    );

    await expect(managedSwitch).not.toBeChecked();
    await expect(
      canvas.queryByRole('textbox', { name: 'Contenant' })
    ).not.toBeInTheDocument();

    await userEvent.click(managedSwitch);
    await userEvent.type(
      await canvas.findByRole('textbox', { name: 'Contenant' }),
      'Sachet plastique'
    );
    await userEvent.type(
      canvas.getByRole('textbox', { name: 'T° de conservation' }),
      'Entre 0 et 3°'
    );

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );
    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        sampleProcedure: {
          unitCount: null,
          minQuantity: null,
          maxQuantity: null,
          container: 'Sachet plastique',
          samplingTemperature: null,
          storageTemperature: 'Entre 0 et 3°',
          maxAnalysisDelay: null
        },
        sampleProcedureManaged: true
      })
    );
  }
});

export const PlanMonoSubstances = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    await userEvent.click(canvas.getByRole('tab', { name: 'Analyses' }));
    await expect(
      canvas.queryByText(/Spécification des substances actives/)
    ).not.toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('tab', { name: 'Paramétrage global' })
    );
    await userEvent.click(
      await canvas.findByTitle('Paramétrer « Analyte(s) » au niveau du plan')
    );
    await userEvent.selectOptions(
      await canvas.findByRole('combobox', { name: /Analyte\(s\)/ }),
      'Mono'
    );

    await userEvent.click(canvas.getByRole('tab', { name: 'Analyses' }));
    await userEvent.click(
      await canvas.findByTitle(
        'Paramétrer « Spécification des substances actives Mono-résidu » au niveau du plan'
      )
    );
    await expect(
      canvas.queryByTitle(
        'Paramétrer « Spécification des substances actives Multi-résidus » au niveau du plan'
      )
    ).not.toBeInTheDocument();
    await userEvent.type(
      await canvas.findByPlaceholderText('Rechercher par libellé'),
      'Glyphosate'
    );
    await userEvent.click(
      await within(canvasElement.ownerDocument.body).findByRole('option', {
        name: 'Glyphosate'
      })
    );

    await userEvent.click(
      canvas.getByRole('tab', { name: 'Paramétrage global' })
    );
    await userEvent.selectOptions(
      await canvas.findByRole('combobox', { name: /Analyte\(s\)/ }),
      'Multi'
    );

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );
    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        substanceKinds: ['Mono', 'Multi'],
        substanceKindsManaged: true,
        monoSubstances: ['RF-1020-001-PPP'],
        monoSubstancesManaged: true
      })
    );
  }
});

export const PlanMatrices = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    const managedSwitch = canvas.getByTitle(
      'Paramétrer « Matrice(s) » au niveau du plan'
    );
    await expect(managedSwitch).not.toBeChecked();
    await expect(
      canvas.queryByRole('button', { name: 'Ajouter catégorie(s) de matrice' })
    ).not.toBeInTheDocument();

    await userEvent.click(managedSwitch);
    await userEvent.click(
      await canvas.findByRole('button', {
        name: 'Ajouter catégorie(s) de matrice'
      })
    );
    const modalElement = canvasElement.ownerDocument.getElementById(
      'programming-sub-plan-matrix-selection-modal'
    ) as HTMLElement;
    const modal = within(modalElement);
    await waitFor(() =>
      expect(modal.getByLabelText('Rechercher une matrice')).toBeVisible()
    );
    await userEvent.click(
      modal.getByRole('button', { name: 'Déplier Prunes et similaires' })
    );
    await userEvent.click(modal.getByRole('checkbox', { name: 'Mirabelles' }));
    await userEvent.click(modal.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(modalElement).not.toBeVisible());

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );
    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        matrices: genSubPlanMatrices(
          'A01GP' as MatrixKind,
          ['A01GS'] as Matrix[]
        ),
        matricesManaged: true
      })
    );
  }
});

const echantillonsModal = (canvasElement: HTMLElement) =>
  canvasElement.querySelector(
    '#programming-plan-sample-copy-modal'
  ) as HTMLElement;

export const PlanSamples = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    const echantillonsSwitch = () =>
      canvas.getByTitle(
        'Paramétrer « Échantillons / Exemplaires » au niveau du plan'
      );
    const substanceKindsSwitch = () =>
      canvas.getByTitle('Paramétrer « Analyte(s) » au niveau du plan');

    await userEvent.click(canvas.getByRole('tab', { name: 'Échantillons' }));
    await expect(echantillonsSwitch()).toBeDisabled();
    await expect(
      canvas.getByText('Paramétrez d’abord les analytes au niveau du plan.')
    ).toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('tab', { name: 'Paramétrage global' })
    );
    await userEvent.click(substanceKindsSwitch());
    for (const substanceKind of ['Multi', 'Mono']) {
      await userEvent.selectOptions(
        await canvas.findByRole('combobox', { name: /Analyte\(s\)/ }),
        substanceKind
      );
    }

    await userEvent.click(canvas.getByRole('tab', { name: 'Échantillons' }));
    await expect(echantillonsSwitch()).toBeEnabled();
    await userEvent.click(echantillonsSwitch());

    const firstSample = within(await canvas.findByTestId('sample-0'));
    await userEvent.click(
      firstSample.getByRole('button', { name: 'Multi-résidus' })
    );
    await userEvent.click(
      firstSample.getByRole('button', { name: 'Mono-résidu' })
    );
    await expect(
      firstSample.getByRole('button', { name: 'Multi-résidus' })
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      firstSample.getByRole('button', { name: 'Mono-résidu' })
    ).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(
      firstSample.getByRole('button', { name: 'Mono-résidu' })
    );
    await expect(
      firstSample.getByRole('button', { name: 'Mono-résidu' })
    ).toHaveAttribute('aria-pressed', 'false');
    await expect(
      firstSample.getByTitle('Modifier l’exemplaire 1 de l’échantillon 1')
    ).toBeDisabled();
    await expect(
      firstSample.getByTitle('Supprimer l’échantillon 1')
    ).toBeDisabled();

    await userEvent.click(
      firstSample.getByTitle('Modifier l’exemplaire 2 de l’échantillon 1')
    );
    const modal = within(echantillonsModal(canvasElement));
    await waitFor(() =>
      expect(modal.getByRole('button', { name: 'Enregistrer' })).toBeVisible()
    );
    await expect(modal.getByLabelText('Préleveur')).toBeChecked();
    await userEvent.click(modal.getByLabelText('Préleveur'));
    await userEvent.click(modal.getByLabelText('Détenteur'));
    await userEvent.click(modal.getByRole('button', { name: 'Enregistrer' }));
    await expect(
      modal.getByText('Veuillez sélectionner au moins un destinataire.')
    ).toBeInTheDocument();
    await userEvent.click(modal.getByLabelText('Détenteur'));
    await userEvent.click(modal.getByLabelText('Obligatoire'));
    await userEvent.click(modal.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() =>
      expect(echantillonsModal(canvasElement)).not.toBeVisible()
    );
    await expect(
      firstSample.getByTitle('Modifier l’exemplaire 2 de l’échantillon 1')
    ).toHaveTextContent('Détenteur(obligatoire)');

    await userEvent.click(
      canvas.getByRole('button', { name: 'Ajouter un échantillon' })
    );
    const secondSample = within(canvas.getByTestId('sample-1'));
    await expect(
      secondSample.getByTitle('Modifier l’exemplaire 2 de l’échantillon 2')
    ).toHaveTextContent('Détenteur(obligatoire)');
    await userEvent.click(
      secondSample.getByRole('button', { name: 'Mono-résidu' })
    );

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );
    const [laboratoryCopy, , optionalCopy] =
      defaultProgrammingPlanSample.copies;
    const copies = [
      laboratoryCopy,
      { required: true, recipientKinds: ['Operator'] },
      optionalCopy
    ];
    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        substanceKinds: ['Multi', 'Mono'],
        substanceKindsManaged: true,
        echantillons: [
          { substanceKinds: ['Multi'], copies },
          { substanceKinds: ['Mono'], copies }
        ],
        echantillonsManaged: true
      })
    );

    await userEvent.click(
      canvas.getByRole('tab', { name: 'Paramétrage global' })
    );
    await userEvent.click(substanceKindsSwitch());
    await userEvent.click(canvas.getByRole('tab', { name: 'Échantillons' }));
    await expect(echantillonsSwitch()).not.toBeChecked();
    await expect(echantillonsSwitch()).toBeDisabled();
  }
});

export const SubPlanSamplesIncompleteCannotComplete = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        FruitsSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    );

    await waitFor(() =>
      expect(canvas.getByRole('tab', { name: 'Échantillons' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
    );
    await expect(
      canvas.getByText('Veuillez configurer au moins un échantillon.')
    ).toBeInTheDocument();
    await expect(completionModal(canvasElement)).not.toBeVisible();

    await userEvent.click(
      await canvas.findByRole('button', { name: 'Ajouter un échantillon' })
    );
    await userEvent.click(
      within(canvas.getByTestId('sample-0')).getByRole('button', {
        name: 'Mono-résidu'
      })
    );
    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    );
    await expect(
      await canvas.findByText(
        'Veuillez choisir au moins un analyte pour l’échantillon 2.'
      )
    ).toBeInTheDocument();

    await userEvent.click(canvas.getByTitle('Supprimer l’échantillon 2'));
    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    );
    await confirmCompletion(canvasElement);

    await waitFor(() =>
      expect(updateProgrammingSubPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        programmingSubPlanId: FruitsSubPlanId,
        ...subPlanSettings[FruitsSubPlanId],
        echantillons: [
          { ...defaultProgrammingPlanSample, substanceKinds: ['Mono'] }
        ],
        settingsCompleted: true
      })
    );
  }
});

export const SubPlanOverlappingSubstancesCannotComplete = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ],
    apiClient: getMockApi({
      ...mockApiConf,
      useFindProgrammingSubPlanSettingsQuery: {
        data: {
          ...subPlanSettings[CerealesSubPlanId],
          substanceKinds: ['Mono', 'Multi'],
          echantillons: [
            {
              ...defaultProgrammingPlanSample,
              substanceKinds: ['Mono', 'Multi']
            }
          ],
          monoSubstances: ['RF-1020-001-PPP'],
          multiSubstances: ['RF-1020-001-PPP']
        }
      }
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    );

    await waitFor(() =>
      expect(canvas.getByRole('tab', { name: 'Analyses' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
    );
    await expect(
      await canvas.findByText(
        'Glyphosate est à la fois en mono-résidu et en multi-résidus.'
      )
    ).toBeVisible();
    await expect(completionModal(canvasElement)).not.toBeVisible();
    await expect(updateProgrammingSubPlanSettings).not.toHaveBeenCalled();
  }
});

export const SubPlanSampleAnalyteMovedToAnotherSample = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        FruitsSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const addSample = () =>
      canvas.getByRole('button', { name: 'Ajouter un échantillon' });
    const monoTag = (sampleIndex: number) =>
      within(canvas.getByTestId(`sample-${sampleIndex}`)).getByRole('button', {
        name: 'Mono-résidu'
      });

    await userEvent.click(canvas.getByRole('tab', { name: 'Échantillons' }));
    await userEvent.click(
      await canvas.findByRole('button', { name: 'Ajouter un échantillon' })
    );
    await userEvent.click(monoTag(1));

    await expect(monoTag(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(monoTag(0)).toBeEnabled();
    await expect(addSample()).toBeDisabled();

    await userEvent.click(monoTag(0));

    await expect(monoTag(0)).toHaveAttribute('aria-pressed', 'true');
    await expect(monoTag(1)).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(monoTag(0));

    await expect(monoTag(0)).toHaveAttribute('aria-pressed', 'false');
    await expect(addSample()).toBeEnabled();
  }
});

export const SubPlanInheritedStages = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        FruitsSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await expect(canvas.getByTitle('Géré par le plan')).toBeInTheDocument();
    await expect(
      canvas.queryByRole('button', {
        name: 'Modifier les stades de prélèvement'
      })
    ).not.toBeInTheDocument();
    await expect(
      canvas.getByText('Transformation', { selector: '.fr-tag' })
    ).toBeInTheDocument();
    await expect(
      canvas.queryByRole('button', { name: 'Transformation' })
    ).not.toBeInTheDocument();

    await userEvent.click(canvas.getByTitle('Géré par le plan'));
    await expect(canvas.getByTitle('Détaché du plan')).toBeInTheDocument();
    await expect(
      canvas.getByRole('button', {
        name: 'Modifier les stades de prélèvement'
      })
    ).toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );
    await waitFor(() =>
      expect(updateProgrammingSubPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        programmingSubPlanId: FruitsSubPlanId,
        ...subPlanSettings[FruitsSubPlanId],
        stagesManaged: true
      })
    );
  }
});

export const SubPlanDetachedStages = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await expect(canvas.getByTitle('Détaché du plan')).toBeInTheDocument();
    await expect(
      canvas.getByRole('button', {
        name: 'Modifier les stades de prélèvement'
      })
    ).toBeInTheDocument();
    await expect(
      canvas.getByText('Production primaire végétale', { selector: '.fr-tag' })
    ).toBeInTheDocument();

    await userEvent.click(canvas.getByTitle('Détaché du plan'));
    await expect(canvas.getByTitle('Géré par le plan')).toBeInTheDocument();
    await expect(
      canvas.getByText('Transformation', { selector: '.fr-tag' })
    ).toBeInTheDocument();
    await expect(
      canvas.queryByText('Production primaire végétale', {
        selector: '.fr-tag'
      })
    ).not.toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );
    await waitFor(() =>
      expect(updateProgrammingSubPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        programmingSubPlanId: CerealesSubPlanId,
        ...subPlanSettings[CerealesSubPlanId],
        stages: [{ stage: 'TRANSFORMATION', subStages: [] }],
        stagesManaged: false
      })
    );
  }
});

export const SubPlanManagedField = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        AnimauxSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.click(
      canvas.getByRole('tab', { name: 'Formulaire préleveur' })
    );

    const fieldItem = () =>
      within(
        canvas
          .getByTitle('Retirer')
          .closest('.programming-sub-plan-field-item') as HTMLElement
      );

    await expect(fieldItem().getByTitle('Hérité du plan')).toBeInTheDocument();
    await expect(fieldItem().getByLabelText('Obligatoire')).toBeDisabled();

    await userEvent.click(fieldItem().getByTitle('Hérité du plan'));
    await expect(
      fieldItem().getByTitle('Piloté par le sous-plan')
    ).toBeInTheDocument();
    await expect(fieldItem().getByLabelText('Obligatoire')).toBeEnabled();

    await userEvent.click(fieldItem().getByTitle('Retirer'));
    await waitFor(() =>
      expect(
        canvas.queryByText('Champ espece', { selector: 'p' })
      ).not.toBeInTheDocument()
    );

    await userEvent.click(
      canvas.getByText('Ajouter un descripteur', { selector: 'button' })
    );
    const addModal = within(
      canvasElement.querySelector(
        '#sampler-form-add-field-modal'
      ) as HTMLElement
    );
    await waitFor(() =>
      expect(addModal.getByLabelText(/^Descripteur/)).toBeVisible()
    );
    await userEvent.type(addModal.getByLabelText(/^Descripteur/), 'esp');
    await userEvent.click(
      await screen.findByRole('option', { name: /espece/ })
    );
    await userEvent.click(
      addModal.getByText('Ajouter', { selector: 'button' })
    );

    await waitFor(() =>
      expect(
        canvas.getByText('Champ espece', { selector: 'p' })
      ).toBeInTheDocument()
    );
    await expect(fieldItem().getByTitle('Hérité du plan')).toBeInTheDocument();
    await expect(fieldItem().getByLabelText('Obligatoire')).toBeDisabled();
  }
});

export const SubPlanManagedFieldRelockRestoresPlanValues = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        AnimauxSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.click(
      canvas.getByRole('tab', { name: 'Formulaire préleveur' })
    );

    const fieldItem = () =>
      within(
        canvas
          .getByTitle('Retirer')
          .closest('.programming-sub-plan-field-item') as HTMLElement
      );
    const resetButton = () =>
      canvas.queryByRole('button', { name: 'Réinitialiser les modifications' });

    await userEvent.click(fieldItem().getByTitle('Hérité du plan'));
    await userEvent.click(fieldItem().getByLabelText('Obligatoire'));
    await expect(fieldItem().getByLabelText('Obligatoire')).not.toBeChecked();
    await expect(resetButton()).toBeEnabled();

    await userEvent.click(fieldItem().getByTitle('Piloté par le sous-plan'));

    await expect(fieldItem().getByTitle('Hérité du plan')).toBeInTheDocument();
    await expect(fieldItem().getByLabelText('Obligatoire')).toBeChecked();
    await expect(resetButton()).not.toBeInTheDocument();
  }
});

export const PlanNationalCoordinators = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    const select = canvas.getByRole('combobox', {
      name: /Propriétaire\(s\) du plan/
    });
    await expect(select).toBeEnabled();
    await expect(
      canvas.getByRole('button', { name: nationalCoordinator.name as string })
    ).toBeInTheDocument();

    await userEvent.selectOptions(select, otherNationalCoordinator.id);

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        nationalCoordinators: [nationalCoordinator, otherNationalCoordinator]
      })
    );
  }
});

export const PlanWithoutNationalCoordinator = meta.story({
  parameters: {
    apiClient: getMockApi({
      ...mockApiConf,
      useFindProgrammingPlanSettingsQuery: {
        data: { ...planSettings, nationalCoordinators: [] }
      }
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    );
    await confirmCompletion(canvasElement);

    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          programmingPlanId: PPVPlanId,
          nationalCoordinators: [],
          settingsCompleted: true
        })
      )
    );
  }
});

export const PlanNationalCoordinatorsLockedForCoordinator = meta.story({
  parameters: {
    preloadedState: {
      auth: {
        authUser: genAuthUser({
          userRole: 'NationalCoordinator',
          id: nationalCoordinator.id
        })
      }
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.getByRole('combobox', {
        name: /Propriétaire\(s\) du plan/
      })
    ).toBeDisabled();
    await expect(
      canvas.getByRole('button', {
        name: 'Modifier les stades de prélèvement'
      })
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    ).toBeInTheDocument();
  }
});

export const PlanReadOnlyForNonCoordinator = meta.story({
  parameters: {
    preloadedState: {
      auth: {
        authUser: genAuthUser({
          userRole: 'NationalCoordinator',
          id: otherNationalCoordinator.id
        })
      }
    }
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    const stages = canvas.getByRole('button', {
      name: 'Modifier les stades de prélèvement'
    });
    stages.focus();
    await expect(stages).not.toHaveFocus();

    const coordinators = canvas.getByRole('combobox', {
      name: /Propriétaire\(s\) du plan/
    });
    coordinators.focus();
    await expect(coordinators).not.toHaveFocus();

    await userEvent.click(
      canvas.getByRole('tab', { name: 'Formulaire préleveur' })
    );
    const addField = await canvas.findByRole('button', {
      name: 'Ajouter un descripteur'
    });
    addField.focus();
    await expect(addField).not.toHaveFocus();

    await expect(
      canvas.queryByRole('button', { name: 'Enregistrer en brouillon' })
    ).not.toBeInTheDocument();
    await expect(
      canvas.queryByRole('button', { name: 'Enregistrer et terminer' })
    ).not.toBeInTheDocument();
    await expect(
      canvasElement.querySelector('.fr-icon-delete-bin-line')
    ).not.toBeInTheDocument();
    await expect(
      canvas.queryByRole('button', { name: 'Ajouter' })
    ).not.toBeInTheDocument();
  }
});

export const SubPlanHasNoNationalCoordinators = meta.story({
  parameters: {
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.getByRole('button', {
        name: 'Modifier les stades de prélèvement'
      })
    ).toBeInTheDocument();
    await expect(
      canvas.queryByRole('combobox', {
        name: /Propriétaire\(s\) du plan/
      })
    ).not.toBeInTheDocument();
    await expect(
      canvas.queryByRole('combobox', { name: 'Instruction technique' })
    ).not.toBeInTheDocument();
  }
});

export const PlanNewTechnicalInstruction = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();
    createDocumentUpload.mockClear();

    const file = new File(['%PDF'], 'nouvelle-it.pdf', {
      type: 'application/pdf'
    });
    await userEvent.upload(
      canvasElement.querySelector('input[type="file"]') as HTMLInputElement,
      file
    );
    await expect(
      canvas.getByRole('link', { name: 'nouvelle-it.pdf' })
    ).toHaveAttribute('target', '_blank');
    await expect(
      canvas.queryByRole('combobox', { name: 'Instruction technique' })
    ).not.toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        technicalInstruction: {
          id: uploadedDocumentId,
          filename: 'nouvelle-it.pdf'
        }
      })
    );
    await expect(createDocumentUpload).toHaveBeenCalledWith(file);
  }
});

export const PlanSaveInProgress = meta.story({
  parameters: {
    apiClient: getMockApi({
      ...mockApiConf,
      useCreateDocumentUploadMutation: [
        createDocumentUpload,
        { isLoading: true }
      ]
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    ).toBeDisabled();
    await expect(
      canvas.getByRole('button', { name: 'Enregistrer et terminer' })
    ).toBeDisabled();
  }
});

export const PlanExistingTechnicalInstruction = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();
    createDocumentUpload.mockClear();

    const select = canvas.getByRole('combobox', {
      name: 'Instruction technique'
    });
    await expect(
      within(select).queryByRole('option', { name: 'Règlement' })
    ).not.toBeInTheDocument();
    await userEvent.selectOptions(select, technicalInstruction.id);

    await expect(
      canvas.getByRole('link', { name: 'Instruction technique 2026' })
    ).toHaveAttribute('target', '_blank');
    await expect(
      canvas.queryByRole('combobox', { name: 'Instruction technique' })
    ).not.toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        technicalInstruction: {
          id: technicalInstruction.id,
          filename: technicalInstruction.filename
        }
      })
    );
    await expect(createDocumentUpload).not.toHaveBeenCalled();
  }
});

export const PlanRemoveTechnicalInstruction = meta.story({
  parameters: {
    apiClient: getMockApi({
      ...mockApiConf,
      useFindProgrammingPlanSettingsQuery: {
        data: {
          ...planSettings,
          technicalInstruction: {
            id: technicalInstruction.id,
            filename: technicalInstruction.filename
          }
        }
      }
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    await userEvent.click(
      canvas.getByRole('button', {
        name: 'Supprimer l’instruction technique'
      })
    );

    await expect(
      canvas.getByRole('combobox', { name: 'Instruction technique' })
    ).toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        technicalInstruction: null
      })
    );
  }
});

export const PlanNationalCoordinatorWithoutName = meta.story({
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingPlanSettings.mockClear();

    await userEvent.selectOptions(
      canvas.getByRole('combobox', {
        name: /Propriétaire\(s\) du plan/
      }),
      neverLoggedNationalCoordinator.id
    );

    await expect(
      canvas.getByRole('button', {
        name: neverLoggedNationalCoordinator.email
      })
    ).toBeInTheDocument();

    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(updateProgrammingPlanSettings).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        ...planSettings,
        nationalCoordinators: [
          nationalCoordinator,
          neverLoggedNationalCoordinator
        ]
      })
    );
  }
});

const submittedToRegionsForCoordinator = {
  preloadedState: {
    auth: {
      authUser: genAuthUser({
        userRole: 'NationalCoordinator',
        id: nationalCoordinator.id
      })
    }
  },
  apiClient: getMockApi({
    ...mockApiConf,
    useFindProgrammingPlansQuery: {
      data: [
        {
          ...ppvPlan,
          nationalStatus: { status: 'SubmittedToRegion' as const }
        }
      ]
    }
  })
};

export const PlanDeleteForbiddenForCoordinatorWhenSubmitted = meta.story({
  parameters: submittedToRegionsForCoordinator,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      await canvas.findByTitle('Ce plan a été soumis aux régions.')
    ).toBeDisabled();
  }
});

export const PlanDelete = meta.story({
  parameters: {
    apiClient: getMockApi({
      ...mockApiConf,
      useFindProgrammingPlansQuery: {
        data: [
          genProgrammingPlan({
            id: PPVPlanId,
            year: 2026,
            domainId: pesticide2026.id,
            title: 'Production primaire végétale',
            settingsCompleted: false,
            subPlans: [cerealesSubPlan]
          })
        ]
      },
      useDeleteProgrammingPlanMutation: [deleteProgrammingPlan, {}]
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    deleteProgrammingPlan.mockClear();

    await userEvent.click(canvas.getByTitle('Supprimer'));

    const modal = within(
      canvasElement.querySelector<HTMLElement>(
        '#programming-plan-delete-modal'
      ) as HTMLElement
    );

    await waitFor(() =>
      expect(modal.getByText('Production primaire végétale')).toBeVisible()
    );
    await expect(
      modal.getByText(
        'La suppression entraîne aussi celle de 1 sous-plan et de leur paramétrage.'
      )
    ).toBeInTheDocument();

    await userEvent.click(modal.getByText('Supprimer'));

    await waitFor(() =>
      expect(deleteProgrammingPlan).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId
      })
    );
  }
});

export const SubPlanDelete = meta.story({
  parameters: {
    apiClient: getMockApi({
      ...mockApiConf,
      useDeleteProgrammingSubPlanMutation: [deleteProgrammingSubPlan, {}]
    }),
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    deleteProgrammingSubPlan.mockClear();

    await userEvent.click(canvas.getByTitle('Supprimer'));

    const modal = within(
      canvasElement.querySelector<HTMLElement>(
        '#programming-plan-delete-modal'
      ) as HTMLElement
    );

    await waitFor(() =>
      expect(modal.getByText(`101 - ${cerealesName}`)).toBeVisible()
    );
    await userEvent.click(modal.getByText('Supprimer'));

    await waitFor(() =>
      expect(deleteProgrammingSubPlan).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId,
        programmingSubPlanId: CerealesSubPlanId
      })
    );
  }
});

export const SubPlanDeleteForbiddenForCoordinatorWhenSubmitted = meta.story({
  parameters: {
    ...submittedToRegionsForCoordinator,
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      await canvas.findByTitle(
        'Le plan de ce sous-plan a été soumis aux régions.'
      )
    ).toBeDisabled();
  }
});

export const SubPlanAdd = meta.story({
  parameters: {
    apiClient: getMockApi({
      ...mockApiConf,
      useCreateProgrammingSubPlanMutation: [createProgrammingSubPlan, {}]
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    createProgrammingSubPlan.mockClear();

    await userEvent.click(canvas.getByRole('button', { name: 'Ajouter' }));

    await waitFor(() =>
      expect(createProgrammingSubPlan).toHaveBeenCalledWith({
        programmingPlanId: PPVPlanId
      })
    );
    await expect(
      await canvas.findByRole('heading', { name: fruitsName })
    ).toBeInTheDocument();
  }
});

export const SubPlanAddHiddenWhenCampaignLaunched = meta.story({
  parameters: {
    apiClient: getMockApi({
      ...mockApiConf,
      useFindProgrammingPlansQuery: {
        data: [
          {
            ...ppvPlan,
            launchedAt: new Date('2026-03-01'),
            launchedBy: NationalCoordinatorId
          }
        ]
      }
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByText('3 sous-plans')).toBeInTheDocument();
    await expect(
      canvas.queryByRole('button', { name: 'Ajouter' })
    ).not.toBeInTheDocument();
  }
});

export const PlanSubmittedToRegionLocksSettings = meta.story({
  parameters: {
    apiClient: getMockApi({
      ...mockApiConf,
      useFindProgrammingPlansQuery: {
        data: [{ ...ppvPlan, nationalStatus: { status: 'SubmittedToRegion' } }]
      }
    })
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(
      await canvas.findByText('Transformation', { selector: '.fr-tag' })
    ).toBeInTheDocument();
    await expect(
      canvas.queryByRole('button', {
        name: 'Modifier les stades de prélèvement'
      })
    ).not.toBeInTheDocument();
    await expect(
      canvas.getByTitle(
        'Paramétrer « Stade(s) de prélèvement » au niveau du plan'
      )
    ).toBeDisabled();
    await expect(
      canvas.getByText(
        'Le plan a été soumis aux régions. Certains paramètres ne sont plus modifiables.'
      )
    ).toBeInTheDocument();
    await expect(
      canvas.getByTitle('Paramétrer « Note additionnelle » au niveau du plan')
    ).toBeEnabled();
  }
});

export const SubPlanLaunchedOnlyReordersFields = meta.story({
  parameters: {
    apiClient: getMockApi({
      ...mockApiConf,
      useFindProgrammingPlansQuery: {
        data: [
          {
            ...ppvPlan,
            nationalStatus: { status: 'SubmittedToRegion' },
            launchedAt: new Date('2026-03-01'),
            launchedBy: NationalCoordinatorId
          }
        ]
      }
    }),
    initialEntries: [
      AppRouteLinks.ProgrammingPlanSettingsSubPlanRoute.link(
        PPVPlanId,
        CerealesSubPlanId
      )
    ]
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    updateProgrammingSubPlanSettings.mockClear();

    await userEvent.click(
      await canvas.findByRole('tab', { name: 'Formulaire préleveur' })
    );

    await expect(
      await canvas.findByRole('button', { name: 'Ajouter un descripteur' })
    ).toBeDisabled();
    for (const removeButton of canvas.getAllByTitle('Retirer')) {
      await expect(removeButton).toBeDisabled();
    }

    await userEvent.click(canvas.getAllByTitle('Descendre')[0]);
    await userEvent.click(
      canvas.getByRole('button', { name: 'Enregistrer en brouillon' })
    );

    await waitFor(() =>
      expect(updateProgrammingSubPlanSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          fields: [quantiteField, matriceField].map(({ id }) => ({
            fieldId: id,
            required: false,
            optionIds: [],
            inheritance: 'Own',
            managedAtPlanLevel: false
          }))
        })
      )
    );
  }
});
