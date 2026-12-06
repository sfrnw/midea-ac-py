const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
class Element {
  constructor() { this.style = {}; this.attributes = {}; this.listeners = {}; this.disabled = false; }
  attachShadow() { return this.shadowRoot = new Element(); }
  append() {}
  setAttribute(k,v) { this.attributes[k] = v; }
  addEventListener(k,v) { this.listeners[k] = v; }
  dispatchEvent() {}
}
let Feature;
vm.runInNewContext(fs.readFileSync(__dirname + '/midea-fan-speed-feature.js', 'utf8'), {
  HTMLElement: Element, document: {createElement: () => new Element()},
  customElements: {get: () => null, define: (_, cls) => Feature = cls}, window: {}, CustomEvent: class {},
});
const calls = [];
const numberId = 'number.midea_ac_1_fan_speed';
const climateId = 'climate.midea_ac_1';
const feature = new Feature();
feature.setConfig({entity: numberId});
const hass = {
 states: {
  [climateId]: {state: 'heat', attributes: {fan_mode: 'auto', fan_modes: ['auto','max','low']}},
  [numberId]: {state: '102', attributes: {min: 1, step: 1}},
 },
 callService: async (...args) => calls.push(args),
};
(async () => {
 feature.hass = hass;
 assert.equal(feature.speed.textContent, 'Авто');
 assert.equal(feature.autoButton.attributes['aria-pressed'], 'true');
 hass.states[numberId].state = 'unknown';
 feature.hass = hass;
 assert.equal(feature.speed.textContent, 'Авто');
 assert.equal(feature.slider.disabled, false);
 await feature.setSpeed(100);
 assert.equal(JSON.stringify(calls.pop()), JSON.stringify(['number', 'set_value', {entity_id: numberId, value:100}]));
 hass.states[numberId].state = '100';
 hass.states[climateId].attributes.fan_mode = 'max';
 feature.hass = hass;
 assert.equal(feature.speed.textContent, '100%');
 assert.equal(feature.autoButton.attributes['aria-pressed'], 'false');
 await feature.setAuto();
 assert.equal(JSON.stringify(calls.pop()), JSON.stringify(['climate', 'set_fan_mode', {entity_id: climateId, fan_mode:'auto'}]));
 await feature.setSpeed(30);
 assert.equal(calls.pop()[2].value, 30);
 await feature.setSpeed(102);
 assert.equal(calls.length, 0);
 hass.states[climateId].state = 'off';
 feature.hass = hass;
 assert.equal(feature.speed.textContent, 'Выключен');
 await feature.setAuto();
 await feature.setSpeed(100);
 assert.equal(calls.length, 0);
 hass.states[climateId].state = 'unavailable';
 feature.hass = hass;
 assert.equal(feature.speed.textContent, 'Недоступно');
 assert.equal(feature.slider.disabled, true);
 console.log('PASS: Auto (102 and unknown), manual 100/30, service routing, invalid speed, off and unavailable');
})().catch(error => { console.error(error); process.exitCode = 1; });
