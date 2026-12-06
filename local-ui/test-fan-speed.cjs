const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
class Element {
  constructor(tagName) { this.tagName = tagName; this.style = {}; this.attributes = {}; this.listeners = {}; this.disabled = false; }
  attachShadow() { return this.shadowRoot = new Element(); }
  append() {}
  setAttribute(k,v) { this.attributes[k] = v; }
  toggleAttribute(k,v) { if (v) this.attributes[k] = ''; else delete this.attributes[k]; }
  addEventListener(k,v) { this.listeners[k] = v; }
  dispatchEvent() {}
}
let Feature;
vm.runInNewContext(fs.readFileSync(__dirname + '/midea-fan-speed-feature.js', 'utf8'), {
  HTMLElement: Element, document: {createElement: tag => new Element(tag)},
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
  [numberId]: {state: '102', attributes: {min: 1, max: 102, step: 1}},
 },
 callService: async (...args) => calls.push(args),
};
const climate = hass.states[climateId];
const number = hass.states[numberId];
(async () => {
 feature.hass = hass;
 assert.equal(feature.slider.tagName, 'ha-control-slider');
 assert.equal(feature.speed.slot, 'background');
 assert.equal(feature.autoButton.tagName, 'ha-control-button');
 assert.equal(feature.speed.textContent, '');
 assert.equal(feature.autoButton.attributes['aria-pressed'], 'true');
 assert.equal(feature.slider.inert, true);
 assert.equal(feature.slider.max, 100);
 assert.equal(feature.slider.disabled, true);
 assert.notEqual(feature.slider.value, 102);
 assert.equal(hass.states[numberId].state, '102'); // Display projection never changes actual HA state.
 feature.slider.listeners['value-changed']({stopPropagation(){}, detail:{value:100}});
 assert.equal(calls.length, 0); // Auto locks the native slider's service path too.
 number.state = 'unknown';
 feature.hass = hass;
 assert.equal(feature.speed.textContent, '');
 assert.equal(feature.autoButton.disabled, false);
 await feature.setAuto(); // Toggle to manual, initially using the low preset.
 assert.equal(calls.pop()[2].value, 40);
 number.state = '100';
 climate.attributes.fan_mode = 'max';
 feature.hass = hass;
 assert.equal(feature.speed.textContent, '100%');
 assert.equal(feature.slider.inert, false);
 feature.slider.listeners['slider-moved']({detail:{value:55}});
 assert.equal(feature.speed.textContent, '55%');
 feature.slider.listeners['slider-moved']({detail:{value:102}});
 assert.equal(feature.speed.textContent, '100%');
 assert.equal(feature.autoButton.attributes['aria-pressed'], 'false');
 await feature.setAuto();
 assert.equal(JSON.stringify(calls.pop()), JSON.stringify(['climate', 'set_fan_mode', {entity_id: climateId, fan_mode:'auto'}]));
 await feature.setSpeed(30);
 assert.equal(calls.pop()[2].value, 30);
 await feature.setSpeed(102);
 assert.equal(calls.length, 0);
 number.state = '30';
 feature.hass = hass;
 climate.attributes.fan_mode = 'auto';
 number.state = 'unknown';
 feature.hass = hass;
 await feature.setAuto();
 assert.equal(calls.pop()[2].value, 30); // Return to the last observed manual speed.
 for (const mode of ['fan_only','dry','auto','off','unavailable']) {
  climate.state = mode;
  feature.hass = hass;
  assert.equal(feature.autoButton.disabled, true, mode);
  await feature.setAuto();
  assert.equal(calls.length, 0, mode);
 }
 climate.state = 'fan_only';
 climate.attributes.fan_mode = 'low';
 number.state = '40';
 feature.hass = hass;
 assert.equal(feature.slider.inert, false);
 await feature.setSpeed(60);
 assert.equal(calls.pop()[2].value, 60);
 for (const mode of ['dry','auto','off','unavailable']) {
  climate.state = mode;
  feature.hass = hass;
  assert.equal(feature.slider.inert, true, mode);
  await feature.setSpeed(100);
  assert.equal(calls.length, 0, mode);
 }
 console.log('PASS: native controls, max 100, Auto lock/toggle, manual writes, last speed, mode restrictions');
})().catch(error => { console.error(error); process.exitCode = 1; });
