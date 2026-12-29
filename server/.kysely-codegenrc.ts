import { defineConfig } from 'kysely-codegen';

export default defineConfig({
  includePattern: 'public.*',
  excludePattern:
    '(geography_columns|geometry_columns|spatial_ref_sys|knex_migrations|knex_migrations_lock|maestro_ateliers_national_202610061730)',
  outFile: './repositories/kysely.types2.ts',
  dialect: 'postgres',
  camelCase: false,
  overrides: {
    columns: {
      /** !\ DANGER /!\
       * Pour tous les types overrided, faire hyper-gaffe aux nullables et à ce genre de cas particuliers
       * /!\ ------ /!\
       **/
      'analysis.status': 'AnalysisStatus',
      'analysis_dai.id': 'Generated<AnalysisDaiId>',
      'analysis_dai.state': 'AnalysisDaiState',
      'analysis_dai.sent_method': 'SachaCommunicationMethod | null',
      'analysis_dai_documents.analysis_dai_id': 'AnalysisDaiId',
      'analysis_errors.residues': 'AnalysisErrorsResidues',
      'analysis_rai.id': 'Generated<AnalysisRaiId>',
      'analysis_rai.state': 'AnalysisRaiState',
      'analysis_rai.source': 'AnalysisRaiSource',
      'analysis_rai.payload': 'Record<string, unknown> | null',
      'analysis_rai_documents.analysis_rai_id': 'AnalysisRaiId',
      'analysis_residues.analysis_method': 'AnalysisMethod',
      'analysis_residues.compliance':
        'ResidueCompliance | ResidueComplianceDAOA | null',
      'analysis_residues.contamination_sources': 'ContaminationSource[] | null',
      'analysis_residues.reference': 'SSD2Id',
      'analysis_residues.result_kind': 'ResultKind',
      'analysis_residues.analysis_date': 'MaestroDate | null',
      'analysis_residues.analysis_kind': 'AnalysisKind | null',
      'companies.kinds': 'CompanyKind[]',
      'companies.geolocation': 'Point | null',
      'departments.geometry': 'ColumnType<never, unknown, unknown>',
      'documents.kind': 'DocumentKind',
      'laboratories.short_name': 'LaboratoryShortName',
      'laboratories.sacha_communication_method':
        'SachaCommunicationMethod | null',
      'laboratory_agreement_checks.programming_sub_plan_id':
        'ProgrammingSubPlanId',
      'laboratory_agreement_checks.substance_kind': 'SubstanceKind',
      'laboratory_agreements.substance_kind': 'SubstanceKind',
      'laboratory_residue_mappings.ssd2_id': 'SSD2Id | null',
      'matrices.code': 'Matrix',
      'matrices.sacha_sigle': 'MatrixSigleSacha | null',
      'matrix_kind_matrices.matrix_code': 'Matrix',
      'matrix_kind_matrices.matrix_kind_code': 'MatrixKind',
      'matrix_kind.code': 'MatrixKind',
      'notices.type': "'root' | 'dashboard'",
      'prescriptions.programming_sub_plan_id': 'ProgrammingSubPlanId',
      'programming_plan_domains.id': 'Generated<ProgrammingPlanDomainId>',
      'programming_plan_local_status.department':
        "Generated<Department | 'None'>",
      'programming_plan_local_status.region': "Generated<Region | 'None'>",
      'programming_plan_local_status.status': 'ProgrammingPlanStatus',
      'programming_plan_local_status.programming_plan_id': 'ProgrammingPlanId',
      'programming_plan_field_options.programming_plan_field_id':
        'ProgrammingPlanFieldId',
      'programming_plan_field_options.specific_data_field_option_id':
        'SpecificDataFieldOptionId',
      'programming_plan_fields.id': 'Generated<ProgrammingPlanFieldId>',
      'programming_plan_fields.field_id': 'SpecificDataFieldId',
      'programming_plans_raw.domain_id': 'ProgrammingPlanDomainId',
      'programming_plans_raw.id': 'Generated<ProgrammingPlanId>',
      /**
       * /!\ DANGER /!\
       * TODO 2026-11-23 ce sont les mêmes types que programming_sub_plans, ne pas oublier
       * /!\ DANGER /!\
       **/
      'programming_plans_raw.stages':
        'ColumnType<SubPlanStages | null, ProgrammingPlanStagesJson | null | undefined, ProgrammingPlanStagesJson | null>',
      'programming_plans_raw.substance_kinds': 'SubstanceKind[] | null',
      'programming_plans_raw.matrices': 'SubPlanMatrices | null',
      'programming_plans_raw.context': 'ProgrammingPlanContext | null',
      'programming_plans_raw.mono_substances': 'SSD2Id[] | null',
      'programming_plans_raw.multi_substances': 'SSD2Id[] | null',
      'programming_plans_raw.sample_procedure': 'SampleProcedure | null',
      'programming_plans.id': 'ProgrammingPlanId',
      'programming_plans.domain_id': 'ProgrammingPlanDomainId',
      /** /!\ DANGER /!\
       * TODO 2026-11-23 ce sont les mêmes types que programming_sub_plans, ne pas oublier
       * /!\ DANGER /!\
       **/
      'programming_plans.stages':
        'ColumnType<SubPlanStages | null, ProgrammingPlanStagesJson | null | undefined, ProgrammingPlanStagesJson | null >',
      'programming_plans.substance_kinds': 'SubstanceKind[] | null',
      'programming_plans.echantillons':
        'ColumnType<ProgrammingPlanSampleSetting[] | null, ProgrammingPlanSamplesJson | null | undefined, ProgrammingPlanSamplesJson | null>',
      'programming_plans.matrices': 'SubPlanMatrices | null',
      'programming_plans.context': 'ProgrammingPlanContext | null',
      'programming_plans.mono_substances': 'SSD2Id[] | null',
      'programming_plans.multi_substances': 'SSD2Id[] | null',
      'programming_plans.sample_procedure': 'SampleProcedure | null',

      /** /!\ DANGER /!\
       * TODO 2026-11-23 ce sont les mêmes types que programming_sub_plans, ne pas oublier
       * /!\ DANGER /!\
       **/
      'programming_sub_plan_field_options.programming_sub_plan_field_id':
        'ProgrammingSubPlanFieldId',
      'programming_sub_plan_field_options.specific_data_field_option_id':
        'SpecificDataFieldOptionId',
      'programming_sub_plan_fields.id': 'ProgrammingSubPlanFieldId',
      'programming_sub_plan_fields.programming_sub_plan_id':
        'ProgrammingSubPlanId',
      'programming_sub_plan_fields.field_id': 'SpecificDataFieldId',
      'programming_sub_plan_fields.inheritance': 'FieldInheritance',
      'programming_sub_plan_fields.programming_plan_field_id':
        'ProgrammingPlanFieldId | null',
      'programming_sub_plan_fields_raw.id':
        'Generated<ProgrammingSubPlanFieldId>',
      'programming_sub_plan_fields_raw.programming_sub_plan_id':
        'ProgrammingSubPlanId',
      'programming_sub_plan_fields_raw.field_id': 'SpecificDataFieldId',
      'programming_sub_plan_fields_raw.inheritance':
        'Generated<FieldInheritance>',
      'programming_sub_plans.id': 'ProgrammingSubPlanId',
      'programming_sub_plans.sacha_context_sigle': 'SachaContextSigle | null',
      /** /!\ DANGER /!\
       * TODO 2026-11-23 ce sont les mêmes types que programming_plans, ne pas oublier
       * /!\ DANGER /!\
       **/
      'programming_sub_plans.stages':
        'ColumnType<SubPlanStages | null, ProgrammingPlanStagesJson | null | undefined, ProgrammingPlanStagesJson | null >',
      'programming_sub_plans.substance_kinds': 'SubstanceKind[] | null',
      'programming_sub_plans.echantillons':
        'ColumnType<ProgrammingPlanSampleSetting[] | null, ProgrammingPlanSamplesJson | null | undefined, ProgrammingPlanSamplesJson | null>',
      'programming_sub_plans.matrices': 'SubPlanMatrices | null',
      'programming_sub_plans.context': 'ProgrammingPlanContext | null',
      'programming_sub_plans.mono_substances': 'SSD2Id[] | null',
      'programming_sub_plans.multi_substances': 'SSD2Id[] | null',
      'programming_sub_plans.sample_procedure': 'SampleProcedure | null',
      /** /!\ DANGER /!\
       * TODO 2026-11-23 ce sont les mêmes types que programming_plans, ne pas oublier
       * /!\ DANGER /!\
       * /!\ DANGER /!\
       * TODO 2026-11-23 ce sont les mêmes types que programming_plans, ne pas oublier
       * /!\ DANGER /!\
       **/
      'programming_sub_plans_raw.id': 'Generated<ProgrammingSubPlanId>',
      'programming_sub_plans_raw.stages':
        'ColumnType<SubPlanStages | null, ProgrammingPlanStagesJson | null | undefined, ProgrammingPlanStagesJson | null >',
      'programming_sub_plans_raw.substance_kinds': 'SubstanceKind[] | null',
      'programming_sub_plans_raw.matrices': 'SubPlanMatrices | null',
      'programming_sub_plans_raw.context': 'ProgrammingPlanContext | null',
      'programming_sub_plans_raw.mono_substances': 'SSD2Id[] | null',
      'programming_sub_plans_raw.multi_substances': 'SSD2Id[] | null',
      'programming_sub_plans_raw.sample_procedure': 'SampleProcedure | null',
      /** /!\ DANGER /!\
       * TODO 2026-11-23 ce sont les mêmes types que programming_plans, ne pas oublier
       * /!\ DANGER /!\
       **/
      'plans_echantillons.fk_plans_echantillons_id_plans_id':
        'ProgrammingPlanId',
      'plans_echantillons.plans_echantillons_copy2_recipient_kinds':
        'SampleItemRecipientKind[]',
      'plans_echantillons.plans_echantillons_copy3_recipient_kinds':
        'SampleItemRecipientKind[]',
      'plans_echantillons.plans_echantillons_id':
        'Generated<PlanEchantillonId>',
      'plans_echantillons.plans_echantillons_substance_kinds':
        'SubstanceKind[]',
      'sub_plans_echantillons.fk_sub_plans_echantillons_id_sub_plans_id':
        'ProgrammingSubPlanId',
      'sub_plans_echantillons.sub_plans_echantillons_copy2_recipient_kinds':
        'SampleItemRecipientKind[]',
      'sub_plans_echantillons.sub_plans_echantillons_copy3_recipient_kinds':
        'SampleItemRecipientKind[]',
      'sub_plans_echantillons.sub_plans_echantillons_id':
        'Generated<SubPlanEchantillonId>',
      'sub_plans_echantillons.sub_plans_echantillons_substance_kinds':
        'SubstanceKind[]',
      'residue_analytes.reference': 'SSD2Id | null',
      'residue_analytes.result_kind': 'ResultKind | null',
      'sacha_commemoratifs.sigle': 'CommemoratifSigle',
      'sacha_commemoratifs.type_donnee': 'SachaCommemoratifTypeDonnee',
      'sacha_commemoratif_values.sigle': 'CommemoratifValueSigle',
      'sacha_commemoratif_values.commemoratif_sigle': 'CommemoratifSigle',
      'sacha_context_commemoratifs.context_sigle': 'SachaContextSigle',
      'sacha_context_commemoratifs.commemoratif_sigle': 'CommemoratifSigle',
      'sacha_context_commemoratifs.level': 'SachaCommemoratifLevel',
      'sacha_contexts.sigle': 'SachaContextSigle',
      'sacha_residue_mappings.label': 'SachaResidueId',
      'sacha_residue_mappings.ssd2_id': 'SSD2Id',
      'sample_items.substance_kinds': 'SubstanceKind[]',
      'sample_items.recipient_kind': 'SampleItemRecipientKind | null',
      'sample_items.receipt_date': 'MaestroDate | null',
      'sample_items.shipping_date': 'MaestroDate | null',
      'sample_items.destruction_date': 'MaestroDate | null',
      'sample_items.invoicing_date': 'MaestroDate | null',
      'sample_items.paid_date': 'MaestroDate | null',
      'sample_item_status.status': 'SampleStatusType | null',
      'samples.matrices':
        'ColumnType<PartialSampleMatrix[] | null, string | null | undefined, string | null>',
      'samples.programming_sub_plan_id': 'ProgrammingSubPlanId',
      'samples.sampled_date': 'MaestroDate',
      'samples.seves': 'Seves | null',
      'samples.step': 'SampleStep',
      'sample_specific_data_values.field_id': 'SpecificDataFieldId',
      'sample_specific_data_values.option_id':
        'SpecificDataFieldOptionId | null',
      'sample_status.status': 'SampleStatusType',
      'specific_data_field_options.id': 'Generated<SpecificDataFieldOptionId>',
      'specific_data_field_options.sacha_commemoratif_value_sigle':
        'CommemoratifValueSigle | null',
      'specific_data_fields.id': 'Generated<SpecificDataFieldId>',
      'specific_data_fields.sacha_commemoratif_sigle':
        'CommemoratifSigle | null',
      'users.region': 'Region | null',
      'users.department': 'Department | null',
      'users.roles': 'UserRole[]',
      'users.stages': 'Stage[]'
    }
  },
  customImports: {
    Department: 'maestro-shared/referential/Department',
    LaboratoryShortName: 'maestro-shared/referential/Laboratory',
    Region: 'maestro-shared/referential/Region',
    SSD2Id: 'maestro-shared/referential/Residue/SSD2Id',
    Stage: 'maestro-shared/referential/Stage',
    SubPlanStages: 'maestro-shared/referential/Stage',
    AnalysisMethod: 'maestro-shared/schema/Analysis/AnalysisMethod',
    AnalysisStatus: 'maestro-shared/schema/Analysis/AnalysisStatus',
    AnalysisKind: 'maestro-shared/schema/Analysis/Residue/AnalysisKind',
    ContaminationSource:
      'maestro-shared/schema/Analysis/Residue/ContaminationSource',
    PartialResidue: 'maestro-shared/schema/Analysis/Residue/Residue',
    ResidueComplianceDAOA:
      'maestro-shared/schema/Analysis/Residue/ResidueCompliance',
    ResidueCompliance:
      'maestro-shared/schema/Analysis/Residue/ResidueCompliance',
    ResultKind: 'maestro-shared/schema/Analysis/Residue/ResultKind',
    AnalysisDaiId: 'maestro-shared/schema/AnalysisDai/AnalysisDai',
    AnalysisDaiState: 'maestro-shared/schema/AnalysisDai/AnalysisDaiState',
    AnalysisRaiId: 'maestro-shared/schema/AnalysisRai/AnalysisRai',
    AnalysisRaiSource: 'maestro-shared/schema/AnalysisRai/AnalysisRai',
    AnalysisRaiState: 'maestro-shared/schema/AnalysisRai/AnalysisRai',
    CompanyKind: 'maestro-shared/schema/Company/CompanyKind',
    DocumentKind: 'maestro-shared/schema/Document/DocumentKind',
    SachaCommunicationMethod:
      'maestro-shared/schema/Laboratory/SachaCommunicationMethod',
    Matrix: 'maestro-shared/schema/Matrix/MatrixReferential',
    MatrixKind: 'maestro-shared/schema/Matrix/MatrixReferential',
    MatrixSigleSacha: 'maestro-shared/schema/Matrix/MatrixReferential',
    ProgrammingPlanContext: 'maestro-shared/schema/ProgrammingPlan/Context',
    ProgrammingPlanDomainId:
      'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanDomain',
    ProgrammingPlanSampleSetting:
      'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting',
    PlanEchantillonId:
      'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting',
    SubPlanEchantillonId:
      'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanSampleSetting',
    ProgrammingSubPlanId:
      'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan',
    SachaContextSigle:
      'maestro-shared/schema/ProgrammingPlan/ProgrammingSubPlan',
    SampleProcedure: 'maestro-shared/schema/ProgrammingPlan/SampleProcedure',
    SubPlanMatrices: 'maestro-shared/schema/ProgrammingPlan/SubPlanMatrices',
    CommemoratifSigle:
      'maestro-shared/schema/SachaCommemoratif/SachaCommemoratif',
    CommemoratifValueSigle:
      'maestro-shared/schema/SachaCommemoratif/SachaCommemoratif',
    SachaCommemoratifTypeDonnee:
      'maestro-shared/schema/SachaCommemoratif/SachaCommemoratif',
    SachaCommemoratifLevel: 'maestro-shared/schema/SachaContext/SachaContext',
    SampleItemRecipientKind:
      'maestro-shared/schema/Sample/SampleItemRecipientKind',
    PartialSampleMatrix: 'maestro-shared/schema/Sample/SampleMatrix',
    SampleStatusType: 'maestro-shared/schema/Sample/SampleStatus#SampleStatus',
    // import type { SampleStatus as SampleStatusType } from 'maestro-shared/schema/Sample/SampleStatus';
    SampleStep: 'maestro-shared/schema/Sample/SampleStep',
    Seves: 'maestro-shared/schema/Sample/Seves',
    FieldInheritance: 'maestro-shared/schema/SpecificData/FieldInheritance',
    ProgrammingPlanFieldId:
      'maestro-shared/schema/SpecificData/ProgrammingSubPlanFieldConfig',
    ProgrammingSubPlanFieldId:
      'maestro-shared/schema/SpecificData/ProgrammingSubPlanFieldConfig',
    SpecificDataFieldId:
      'maestro-shared/schema/SpecificData/ProgrammingSubPlanFieldConfig',
    SpecificDataFieldOptionId:
      'maestro-shared/schema/SpecificData/ProgrammingSubPlanFieldConfig',
    SubstanceKind: 'maestro-shared/schema/Substance/SubstanceKind',
    UserRole: 'maestro-shared/schema/User/UserRole',
    MaestroDate: 'maestro-shared/utils/date',
    ProgrammingPlanStatus:
      'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanStatus',
    ProgrammingPlanId:
      'maestro-shared/schema/ProgrammingPlan/ProgrammingPlanId',
    ProgrammingPlanSamplesJson: './programmingPlanSettingsRow',
    ProgrammingPlanStagesJson: './programmingPlanSettingsRow',
    AnalysisErrorsResidues: './kysely.helpers',
    SachaResidueId: './kysely.helpers'
  }
});
