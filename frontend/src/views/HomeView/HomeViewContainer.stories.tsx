import preview from '../../../.storybook/preview';

import { HomeViewContainer } from './HomeView';

const meta = preview.meta({
  title: 'Views/HomeViewContainer',
  component: HomeViewContainer
});

export const Default = meta.story({
  args: {
    children: <div>Un super message</div>
  }
});
