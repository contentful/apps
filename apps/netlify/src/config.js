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
  
  const names = readCsvParam(parameters.names);
  const siteIds = readCsvParam(parameters.siteIds);
  const siteNames = readCsvParam(parameters.siteNames);
  const siteUrls = readCsvParam(parameters.siteUrls);

  const events = parseEvents(parameters.events);

  return {
    sites: siteIds.map((siteId, i) => {
      // Events are a list aligned by position
      const siteEvents = events[i];
      const selectedContentTypes =
        siteEvents?.cts === '*' ? siteEvents.cts : readCsvParam(siteEvents?.cts);

      return {
        name: names[i],
        netlifySiteId: siteId,
        netlifySiteName: siteNames[i],
        netlifySiteUrl: siteUrls[i],
        selectedContentTypes,
        assetDeploysOn: siteEvents?.assets || false,
      };
    }),
  };
}
