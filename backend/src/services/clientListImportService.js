const crypto = require('crypto');

const CLIENT_LIST_PREFIX = 'CLIENT_LIST:';

function text(value) {
  return value == null ? '' : String(value).replace(/\s+/g, ' ').trim();
}

function normalizeInn(value) {
  const raw = text(value);
  const match = raw.match(/(?:^|\D)(\d{12}|\d{10})(?:\D|$)/);
  return match?.[1] || null;
}

function normalizeCode(value) {
  const raw = text(value).replace(/\.0$/, '');
  return /^\d+$/.test(raw) ? raw.padStart(8, '0') : '';
}

function stableClientExternalId(name, inn) {
  const identity = `${name.toLocaleLowerCase('ru-RU')}|${inn || ''}`;
  const hash = crypto.createHash('sha1').update(identity).digest('hex').slice(0, 20);
  return `${CLIENT_LIST_PREFIX}GROUP:${hash}`;
}

function stableStandaloneExternalId(inn, code) {
  const identity = inn || code;
  const hash = crypto.createHash('sha1').update(identity).digest('hex').slice(0, 20);
  return `${CLIENT_LIST_PREFIX}STANDALONE:${hash}`;
}

function chooseInn(groupName, points) {
  const normalizedGroupName = groupName.toLocaleLowerCase('ru-RU');
  const namedPoint = points.find((point) => (
    point.inn && point.name.toLocaleLowerCase('ru-RU') === normalizedGroupName
  ));
  return namedPoint?.inn || points.find((point) => point.inn)?.inn || null;
}

function parseClientListRows(rows) {
  const rawGroups = [];
  let current = null;

  for (const row of rows.slice(2)) {
    if (!Array.isArray(row)) continue;
    const code = normalizeCode(row[0]);
    const name = text(row[1]);

    if (!code && name && name.toLocaleLowerCase('ru-RU') !== 'покупатели') {
      current = { name, points: [], seenCodes: new Set() };
      rawGroups.push(current);
      continue;
    }

    if (!code || !name || !current || current.seenCodes.has(code)) continue;
    current.seenCodes.add(code);
    const sourceAddress = text(row[5]);
    current.points.push({
      externalId: code,
      name,
      address: sourceAddress || 'Адрес не указан',
      addressMissing: !sourceAddress,
      inn: normalizeInn(row[3])
    });
  }

  // The 1C report appends ungrouped counterparties after the final named group
  // without a separator. In this format the last real group is small, then a
  // long tail starts with a different INN. Keep that tail out of the last group.
  const lastGroup = rawGroups.at(-1);
  let ungroupedPoints = [];
  if (lastGroup?.points.length >= 50) {
    const anchorInn = chooseInn(lastGroup.name, lastGroup.points);
    const tailStart = lastGroup.points.findIndex((point, index) => (
      index > 0 && point.inn && anchorInn && point.inn !== anchorInn
    ));
    if (tailStart > 0 && tailStart <= 20 && lastGroup.points.length - tailStart >= 50) {
      ungroupedPoints = lastGroup.points.splice(tailStart);
      lastGroup.seenCodes = new Set(lastGroup.points.map((point) => point.externalId));
    }
  }

  const groups = rawGroups.filter((group) => group.points.length > 0);
  const groupedOrganizations = groups.map((group) => {
    const inn = chooseInn(group.name, group.points);
    return {
      externalId: stableClientExternalId(group.name, inn),
      name: group.name,
      inn,
      places: group.points.map((point) => ({
        externalId: point.externalId,
        name: point.name,
        address: point.address,
        addressMissing: point.addressMissing
      })),
      sourceRows: group.points.length
    };
  });
  const standaloneGroups = new Map();
  for (const point of ungroupedPoints) {
    const key = point.inn ? `INN:${point.inn}` : `CODE:${point.externalId}`;
    const existing = standaloneGroups.get(key);
    if (existing) {
      existing.points.push(point);
    } else {
      standaloneGroups.set(key, { name: point.name, inn: point.inn, points: [point] });
    }
  }
  const standaloneOrganizations = Array.from(standaloneGroups.values()).map((group) => ({
    externalId: stableStandaloneExternalId(group.inn, group.points[0].externalId),
    name: group.name,
    inn: group.inn,
    places: group.points.map((point) => ({
      externalId: point.externalId,
      name: point.name,
      address: point.address,
      addressMissing: point.addressMissing
    })),
    sourceRows: group.points.length
  }));
  const organizations = [...groupedOrganizations, ...standaloneOrganizations];
  const places = organizations.flatMap((organization) => organization.places);
  return {
    organizations,
    stats: {
      organizations: organizations.length,
      groupedOrganizations: groupedOrganizations.length,
      standaloneOrganizations: standaloneOrganizations.length,
      places: places.length,
      placesWithoutAddress: places.filter((place) => place.addressMissing).length,
      sourceRows: places.length,
      organizationsWithoutInn: organizations.filter((organization) => !organization.inn).length,
      skippedEmptyGroups: rawGroups.length - groups.length
    }
  };
}

module.exports = {
  CLIENT_LIST_PREFIX,
  normalizeCode,
  normalizeInn,
  parseClientListRows,
  stableClientExternalId
};
