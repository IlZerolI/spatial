import type { Preview } from '@storybook/react';
import React from 'react';
import '../src/styles/globals.css';
import { ThemeProvider } from '../src/components/ui/ThemeProvider';

const preview: Preview = {
  parameters: {
    actions: { argTypesRegex: '^on[A-Z].*' },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    backgrounds: {
      default: 'dark',
      values: [
        { name: 'dark', value: '#0a0e14' },
        { name: 'light', value: '#f8fafc' },
        { name: 'panel', value: '#111820' },
      ],
    },
    viewport: {
      viewports: {
        mobile: { name: 'Mobile', styles: { width: '375px', height: '667px' } },
        tablet: { name: 'Tablet', styles: { width: '768px', height: '1024px' } },
        desktop: { name: 'Desktop', styles: { width: '1440px', height: '900px' } },
        wide: { name: 'Ultrawide', styles: { width: '1920px', height: '1080px' } },
      },
    },
    a11y: {
      config: {
        rules: [
          { id: 'color-contrast', enabled: true },
          { id: 'keyboard', enabled: true },
        ],
      },
    },
  },
  decorators: [
    (Story) => (
      <ThemeProvider>
        <div className="spatial-bg min-h-screen p-4">
          <Story />
        </div>
      </ThemeProvider>
    ),
  ],
  globalTypes: {
    theme: {
      description: 'Global theme for components',
      defaultValue: 'dark',
      toolbar: {
        title: 'Theme',
        icon: 'circlehollow',
        items: ['dark', 'light', 'midnight', 'forest'],
        dynamicTitle: true,
      },
    },
  },
};

export default preview;