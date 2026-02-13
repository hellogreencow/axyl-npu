#!/bin/bash
# EAS pre-build hook: adds llama.rn and expo-build-properties plugins to app.json
# This runs on the EAS build server before prebuild, so llama.rn is available as a node module there.

node -e "
const fs = require('fs');
const config = JSON.parse(fs.readFileSync('app.json', 'utf-8'));

config.expo.plugins = [
  ...(config.expo.plugins || []),
  ['llama.rn', { enableEntitlements: true, entitlementsProfile: 'production', forceCxx20: true }],
  ['expo-build-properties', { ios: { deploymentTarget: '15.0' } }]
];

fs.writeFileSync('app.json', JSON.stringify(config, null, 2));
console.log('Added llama.rn and expo-build-properties plugins to app.json');
"
