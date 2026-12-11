const readCsvParam = (csv) =>
  (csv || '')
    .split(',')
    .map((val) => val.trim())
    .filter((val) => val.length > 0);

// Events are stored as a JSON string; older installations stored a plain object.
const parseEvents = (events) => {
  if (typeof events !== 'string') {
    return events || {};
  }

  try {
    return JSON.parse(events) || {};
  } catch {
    return {};
  }
};

export function configToParameters(config) {
  const flat = {
    ...config.sites.reduce((acc, site, position) => {
      // events[i] belongs to the site at the same position i as in the other lists
      const result = {
        buildHookIds: (acc.buildHookIds || []).concat([site.buildHookId]),
        names: (acc.names || []).concat([site.name]),
        siteIds: (acc.siteIds || []).concat([site.netlifySiteId]),
        siteNames: (acc.siteNames || []).concat([site.netlifySiteName]),
        siteUrls: (acc.siteUrls || []).concat([site.netlifySiteUrl]),
        events: (acc.events || []).concat([
          {
            cts: site.selectedContentTypes,
            assets: site.assetDeploysOn,
          },
        ]),
      };

      if (!site.selectedContentTypes || site.selectedContentTypes.length === 0) {
        delete result.events[position].cts;
      }

      if (!site.assetDeploysOn) {
        delete result.events[position].assets;
      }

      return result;
    }, {}),
  };

  return Object.keys(flat).reduce((acc, key) => {
    if (key === 'events') {
      const flatEvents = flat.events.map(({ cts, assets }) => ({
        cts: Array.isArray(cts) ? cts.join(',') : cts,
        assets,
      }));
      // Installation parameters can't hold objects, so events are stored as a JSON string
      acc = { ...acc, events: JSON.stringify(flatEvents) };
    } else {
      acc = { ...acc, [key]: flat[key].join(',') };
    }

    return acc;
  }, {});
}

export function parametersToConfig(parameters) {
  parameters = parameters || {};
  const buildHookIds = readCsvParam(parameters.buildHookIds);
  const names = readCsvParam(parameters.names);
  const siteIds = readCsvParam(parameters.siteIds);
  const siteNames = readCsvParam(parameters.siteNames);
  const siteUrls = readCsvParam(parameters.siteUrls);

  // Older installations don't have an events property, so we default
  // to an empty object if the key is falsey
  const events = parseEvents(parameters.events);

  return {
    sites: buildHookIds.map((buildHookId, i) => {
      // Events are a list aligned by position; older installations keyed them by build hook id
      const siteEvents = events[i] || events[buildHookId];
      const selectedContentTypes =
        siteEvents?.cts === '*' ? siteEvents.cts : readCsvParam(siteEvents?.cts);

      return {
        buildHookId,
        name: names[i],
        netlifySiteId: siteIds[i],
        netlifySiteName: siteNames[i],
        netlifySiteUrl: siteUrls[i],
        selectedContentTypes,
        assetDeploysOn: siteEvents?.assets || false,
      };
    }),
  };
}
