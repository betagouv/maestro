import preview from '../../../.storybook/preview';
import { CircleProgress } from './CircleProgress';

const meta = preview.meta({
  title: 'Components/CircleProgress',

  component: CircleProgress
});

export const Default = meta.story({
  args: {
    progress: 33,
    sizePx: 100,
    type: 'percentage'
  }
});

export const Big = meta.story({
  args: {
    ...Default.input.args,
    sizePx: 400
  }
});

export const Small = meta.story({
  args: {
    ...Default.input.args,
    sizePx: 50
  }
});
export const Total = meta.story({
  args: {
    ...Default.input.args,
    type: 'total',
    values: [40, 20, 40],
    colors: ['#00A95F', '#E4794A', '#F3EDE5'],
    total: 100
  }
});
export const TotalExceeded = meta.story({
  args: {
    ...Default.input.args,
    type: 'total',
    values: [6, 2],
    total: 6
  }
});
