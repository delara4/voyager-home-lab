const path = require('node:path');
const express = require('express');
const { loadInventory } = require('./inventory');

const app = express();
const host = '127.0.0.1';
const port = 3000;

// Load once at startup. A missing or invalid file throws here, before the
// server listens, so the API never serves a partial inventory.
const inventory = loadInventory(path.join(__dirname, 'data', 'services.json'));

app.get('/', (req, res) => {
    res.send('Welcome to the Voyager API');
});

app.get('/health', (req, res) => {
	res.status(200).json({ status: 'ok' });
});

app.get('/services', (req, res) => {
    res.json({ services: inventory.list() });
});

app.get('/services/:id', (req, res) => {
    const service = inventory.get(req.params.id);
    if (!service) {
        return res.status(404).json({ error: 'service not found', id: req.params.id });
    }
    res.json(service);
});

app.listen(port, host, () => {
    console.log(`Voyager API listening at http://${host}:${port}`);
    console.log(`Loaded ${inventory.list().length} services from inventory`);
});
