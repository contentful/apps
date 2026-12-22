import React from 'react';
import { render, waitFor, configure, cleanup } from '@testing-library/react';

import mockProps from './mockProps';
import mockVariantData from './mockData/mockVariantData';

import EditorPage from '../src/EditorPage';
import { ProjectType } from './constants';
import { expect, vi } from 'vitest';

configure({ testIdAttribute: 'data-test-id' });

describe('EditorPage', () => {
  let sdk;
  beforeEach(() => {
    sdk = mockProps.sdk;
    sdk.entry.fields.experimentId.onValueChanged = (fn) => () => {};

    Date.now = vi.fn(() => 100);
    Math.random = vi.fn(() => 0.5);
  });

  it('should show the reauth modal when no client is available', () => {
    const { getByTestId } = render(<EditorPage sdk={sdk} />);

    expect(getByTestId('reconnect-optimizely')).toBeDefined();
  });

  it('should show the preemtive reconnect warning box', () => {
    const expires = (Date.now() + 50000).toString();
    const { getByTestId } = render(<EditorPage sdk={sdk} client={() => {}} expires={expires} />);

    expect(getByTestId('preemptive-connect')).toBeDefined();
  });

  it('should show the experiment data when loaded', async () => {
    const space = {
      getContentTypes: () => Promise.resolve(mockVariantData.contentTypes),
      getEntries: () => Promise.resolve(mockVariantData.entries),
    };

    let valueChange = null;

    sdk = { ...sdk, space };

    sdk.entry.fields.experimentTitle.setValue = vi.fn();
    sdk.entry.fields.experimentKey.onValueChanged = (fn) => {
      valueChange = fn;
      return () => {};
    };

    const client = {
      getProject: () => Promise.resolve(mockVariantData.project),
      getProjectEnvironments: () => Promise.resolve(mockVariantData.environments),
      getExperiments: () => Promise.resolve(mockVariantData.experiments),
      getResultsUrl: (campaignUrl, experimentId) => {
        return `https://app.optimizely.com/v2/projects/123/results/${campaignUrl}/experiments/${experimentId}`;
      },
      getExperimentResults: () => Promise.resolve(mockVariantData.results),
    };

    const expires = (Date.now + 10000000).toString();
    const { container } = render(
      <EditorPage sdk={sdk} expires={expires} client={client} openAuth={() => {}} />
    );

    await waitFor(() => valueChange('landing-page-hero'));
    await waitFor(() => expect(container));
  });
});

describe('EditorPage variation traffic labels', () => {
  afterEach(cleanup);

  const flagKey = 'hero_banner';
  const environmentKey = 'production';

  const abRule = {
    id: 101,
    key: 'hero_ab_test',
    name: 'Hero A/B test',
    type: 'a/b',
    flag_key: flagKey,
    flag_name: 'Hero banner',
    environment_key: environmentKey,
    enabled: true,
    layer_id: 9001,
    experiment_id: 7001,
  };

  const cmabRule = {
    id: 102,
    key: 'hero_cmab',
    name: 'Hero CMAB',
    type: 'contextual_multi_armed_bandit',
    flag_key: flagKey,
    flag_name: 'Hero banner',
    environment_key: environmentKey,
    enabled: true,
    layer_id: 9002,
    experiment_id: 7002,
  };

  const ruleVariations = {
    [abRule.key]: {
      control: { key: 'control', name: 'Control', variation_id: 1, percentage_included: 3000 },
      treatment: {
        key: 'treatment',
        name: 'Treatment',
        variation_id: 2,
        percentage_included: 7000,
      },
    },
    [cmabRule.key]: {
      control: { key: 'control', name: 'Control', variation_id: 3 },
      treatment: { key: 'treatment', name: 'Treatment', variation_id: 4 },
    },
  };

  const linkingContentType = {
    sys: { id: 'page' },
    name: 'Page',
    displayField: 'title',
    fields: [
      { id: 'title', name: 'Title', type: 'Symbol' },
      { id: 'hero', name: 'Hero', type: 'Link', linkType: 'Entry' },
    ],
  };

  const linkingEntry = {
    sys: { id: 'page-1', contentType: { sys: { id: 'page' } } },
    fields: {
      title: { 'en-US': 'Home' },
      hero: {
        'en-US': { sys: { type: 'Link', linkType: 'Entry', id: mockProps.sdk.ids.entry } },
      },
    },
  };

  const makeField = (value) => ({
    getValue: vi.fn(() => value),
    setValue: vi.fn(() => Promise.resolve()),
    onValueChanged: vi.fn(() => () => {}),
  });

  const renderEditorPageWithRule = (selectedRule) => {
    const sdk = {
      ...mockProps.sdk,
      parameters: {
        ...mockProps.sdk.parameters,
        installation: {
          ...mockProps.sdk.parameters.installation,
          optimizelyProjectType: ProjectType.FeatureExperimentation,
        },
      },
      space: {
        getContentTypes: () => Promise.resolve({ items: [linkingContentType] }),
        getEntries: () => Promise.resolve({ items: [linkingEntry] }),
      },
      entry: {
        ...mockProps.sdk.entry,
        fields: {
          experimentTitle: makeField(''),
          experimentId: makeField(selectedRule.experiment_id.toString()),
          experimentKey: makeField(selectedRule.key),
          flagKey: makeField(flagKey),
          environment: makeField(environmentKey),
          revision: makeField('revision'),
          meta: makeField(undefined),
          variations: makeField(undefined),
        },
      },
    };

    const rules = [abRule, cmabRule];
    const client = {
      getRules: () => Promise.resolve(rules.map((rule) => ({ ...rule }))),
      getRule: (_flagKey, ruleKey) =>
        Promise.resolve({
          ...rules.find((rule) => rule.key === ruleKey),
          variations: ruleVariations[ruleKey],
        }),
      getExperimentResults: () => Promise.resolve({}),
    };

    return render(
      <EditorPage
        sdk={sdk}
        client={client}
        expires={Date.now() + 60 * 60 * 1000}
        openAuth={() => {}}
      />
    );
  };

  it('shows the percentage of traffic for each variation of an a/b rule', async () => {
    const { findByText, queryByText } = renderEditorPageWithRule(abRule);

    expect(await findByText('(30.00% of traffic)')).toBeDefined();
    expect(await findByText('(70.00% of traffic)')).toBeDefined();
    expect(queryByText('(automatic traffic distribution)')).toBeNull();
  });

  it('shows automatic traffic distribution for each variation of a CMAB rule', async () => {
    const { findAllByText, queryByText } = renderEditorPageWithRule(cmabRule);

    expect(await findAllByText('(automatic traffic distribution)')).toHaveLength(2);
    expect(queryByText(/% of traffic/)).toBeNull();
  });
});
