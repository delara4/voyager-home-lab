'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { parseInventory, loadInventory } = require('../inventory');

function validService(overrides = {}) {
    return {
        id: 'example-api',
        name: 'Example API',
        host: 'rocky-vm',
        kind: 'http-api',
        port: 3000,
        managedBy: 'example.service',
        healthUrl: 'http://127.0.0.1:3000/health',
        docs: 'apps/example/README.md',
        ...overrides,
    };
}

function parse(services) {
    return parseInventory(JSON.stringify(services));
}

test('the committed inventory file is valid', () => {
    const inventory = loadInventory(path.join(__dirname, '..', 'data', 'services.json'));
    assert.ok(inventory.list().length > 0);
    assert.equal(inventory.get('voyager-api').port, 3000);
});

test('list returns services in file order', () => {
    const inventory = parse([validService({ id: 'b' }), validService({ id: 'a' })]);
    assert.deepEqual(inventory.list().map((s) => s.id), ['b', 'a']);
});

test('get returns undefined for an unknown id', () => {
    assert.equal(parse([validService()]).get('missing'), undefined);
});

test('null is accepted for port, managedBy, and healthUrl', () => {
    const inventory = parse([validService({ port: null, managedBy: null, healthUrl: null })]);
    assert.equal(inventory.get('example-api').port, null);
});

test('returned services cannot be modified by callers', () => {
    const inventory = parse([validService()]);
    assert.throws(() => { inventory.get('example-api').port = 9999; }, TypeError);
    inventory.list().pop();
    assert.equal(inventory.list().length, 1);
});

test('rejects invalid JSON', () => {
    assert.throws(() => parseInventory('[{"id": '), /not valid JSON/);
});

test('rejects a top-level object instead of an array', () => {
    assert.throws(() => parseInventory('{}'), /must be a JSON array/);
});

test('rejects duplicate ids', () => {
    assert.throws(() => parse([validService(), validService()]), /duplicate id "example-api"/);
});

test('rejects a missing field', () => {
    const service = validService();
    delete service.healthUrl;
    assert.throws(() => parse([service]), /missing field "healthUrl"/);
});

test('rejects an unknown field such as a misspelling', () => {
    assert.throws(() => parse([validService({ healthURL: 'x' })]), /unknown field "healthURL"/);
});

test('rejects an empty required string', () => {
    assert.throws(() => parse([validService({ name: '  ' })]), /"name" must be a non-empty string/);
});

test('rejects ids that are not lowercase slugs', () => {
    for (const id of ['Voyager', 'two words', '-leading', 'double--hyphen']) {
        assert.throws(() => parse([validService({ id })]), /"id" must be lowercase/, id);
    }
});

test('rejects out-of-range or non-integer ports', () => {
    for (const port of [0, 65536, 22.5, '22']) {
        assert.throws(() => parse([validService({ port })]), /"port" must be null or an integer/, String(port));
    }
});

test('rejects a healthUrl that is not http(s)', () => {
    assert.throws(() => parse([validService({ healthUrl: '127.0.0.1:3000/health' })]), /"healthUrl"/);
});
