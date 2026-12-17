'use strict';

// Service inventory: loads, validates, and looks up the lab's declared services.
// This module has no Express dependency, so it can be tested without a server
// and later re-implemented on PostgreSQL behind the same list()/get() interface.

const fs = require('node:fs');

const FIELDS = ['id', 'name', 'host', 'kind', 'port', 'managedBy', 'healthUrl', 'docs'];
const REQUIRED_TEXT_FIELDS = ['id', 'name', 'host', 'kind', 'docs'];
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function validateService(service, index) {
    if (service === null || typeof service !== 'object' || Array.isArray(service)) {
        throw new Error(`service[${index}] must be an object`);
    }

    const label = `service[${index}] (${service.id ?? 'no id'})`;

    // Every field must be present. null means "not recorded"; a missing key is
    // more likely a typo or an omission, so it is rejected.
    for (const field of FIELDS) {
        if (!(field in service)) {
            throw new Error(`${label}: missing field "${field}"`);
        }
    }
    for (const field of Object.keys(service)) {
        if (!FIELDS.includes(field)) {
            throw new Error(`${label}: unknown field "${field}"`);
        }
    }

    for (const field of REQUIRED_TEXT_FIELDS) {
        if (typeof service[field] !== 'string' || service[field].trim() === '') {
            throw new Error(`${label}: "${field}" must be a non-empty string`);
        }
    }

    if (!ID_PATTERN.test(service.id)) {
        throw new Error(`${label}: "id" must be lowercase letters, digits, and single hyphens`);
    }

    const { port } = service;
    if (port !== null && !(Number.isInteger(port) && port >= 1 && port <= 65535)) {
        throw new Error(`${label}: "port" must be null or an integer from 1 to 65535`);
    }

    if (service.managedBy !== null && typeof service.managedBy !== 'string') {
        throw new Error(`${label}: "managedBy" must be null or a string`);
    }

    if (service.healthUrl !== null &&
        (typeof service.healthUrl !== 'string' || !/^https?:\/\//.test(service.healthUrl))) {
        throw new Error(`${label}: "healthUrl" must be null or an http(s) URL`);
    }
}

function parseInventory(jsonText) {
    let data;
    try {
        data = JSON.parse(jsonText);
    } catch (err) {
        throw new Error(`inventory is not valid JSON: ${err.message}`);
    }

    if (!Array.isArray(data)) {
        throw new Error('inventory must be a JSON array of services');
    }

    const byId = new Map();
    data.forEach((service, index) => {
        validateService(service, index);
        if (byId.has(service.id)) {
            throw new Error(`service[${index}]: duplicate id "${service.id}"`);
        }
        byId.set(service.id, Object.freeze({ ...service }));
    });

    const services = [...byId.values()];

    return {
        list: () => [...services],
        get: (id) => byId.get(id),
    };
}

function loadInventory(filePath) {
    return parseInventory(fs.readFileSync(filePath, 'utf8'));
}

module.exports = { parseInventory, loadInventory };
