import type { Meta, StoryObj } from '@storybook/react';
import { PerformanceMonitor } from './PerformanceMonitor';

const meta: Meta<typeof PerformanceMonitor> = {
  title: 'UI/PerformanceMonitor',
  component: PerformanceMonitor,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div style={{ width: '400px', height: '500px' }}>
      <PerformanceMonitor />
    </div>
  ),
};

export const Minimized: Story = {
  render: () => (
    <div style={{ width: '400px', height: '500px' }}>
      <PerformanceMonitor />
    </div>
  ),
};