import { genPartialAnalysis } from 'maestro-shared/test/analysisFixtures';
import preview from '../../../../../.storybook/preview';
import { getMockApi } from '../../../../services/mockApiClient';
import { AnalysisDocumentPreview } from './AnalysisDocumentPreview';

const meta = preview.meta({
  title: 'Views/AnalysisDocumentPreview',
  component: AnalysisDocumentPreview,
  args: {
    partialAnalysis: genPartialAnalysis({}),
    sampleId: 'fakeAnalysisId',
    itemNumber: 1,
    copyNumber: 1,
    readonly: true
  }
});

export const Default = meta.story();

export const NotReadonly = meta.story({
  args: {
    readonly: false
  }
});

export const WithHistory = meta.story({
  parameters: {
    apiClient: getMockApi({
      useGetAnalysisReportDocumentIdsQuery: {
        data: ['document1Id', 'document2Id', 'document3Id']
      }
    })
  }
});
