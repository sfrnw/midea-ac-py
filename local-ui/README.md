# Midea Auto versus 100% fan speed

Midea represents automatic fan control as `FanSpeed.AUTO = 102`, while
`FanSpeed.MAX = 100` means manual maximum speed. The number entity previously
returned 102 even though its declared maximum is 100. A numeric slider cannot
represent automatic control, and its thumb reaches the maximum position.

The integration fix returns `None` for values outside the number entity's range.
Home Assistant therefore reports an unknown numeric value in Auto, while the
climate entity remains authoritative with `fan_mode: auto`. The number entity
stays available while powered on, so setting a manual speed still works.
Manual 100%, named manual speeds, custom integer speeds, and the existing float
to integer conversion are preserved.

The optional dashboard feature here replaces a local numeric-only feature:

- Percentages appear inside the native slider, including drag previews. There
  is no extra caption row, Auto caption, or floating percentage tooltip.
  Auto is indicated only by the header toggle; no manual percentage is shown
  inside the disabled slider while Auto is active.
- The Auto toggle sits at the upper right of the tile header and uses the native
  `ha-control-button`. When selected, it inherits the tile's HVAC mode color;
  otherwise it is gray.
- The original native `ha-control-slider` is used with the same numeric-input
  feature styles. Its maximum is always 100, never the protocol sentinel 102.
- The slider is hidden while the AC is off or unavailable, and reappears when
  the device is active. The header toggle is retained.
- Auto disables the slider. Toggling Auto off restores the last observed manual
  speed (40% on a fresh page if none was observed).
- Auto selection is enabled only in cooling and heating, and only if `auto`
  appears in the device's fan modes. Other modes have not been verified for this
  appliance and are deliberately not enabled for Auto selection.
- In dry and automatic HVAC modes, manual fan control is also disabled. The user
  confirmed that dry does not support selecting Auto. Fan-only permits manual
  speed selection but Auto selection remains disabled pending verification.
- No HVAC operation mode or target temperature is changed by these controls.
- The hidden native numeric-input feature loads the module that defines the
  native controls. The visible slider has explicit limits and guarded commands;
  no synthetic Home Assistant entity state is used.

## Installation

Apply `custom_components/midea_ac/number.py` to an existing Midea Smart AC
installation and restart Home Assistant. For this optional dashboard feature,
copy `midea-fan-speed-feature.js` to
`/config/www/midea-fan-speed-feature-native-2d8b8eaad8cb.js`, register it as a JavaScript
module resource at `/local/midea-fan-speed-feature-native-2d8b8eaad8cb.js`, and use:

```yaml
type: custom:midea-fan-speed-feature
entity: number.midea_ac_DEVICE_ID_fan_speed
climate_entity: climate.midea_ac_DEVICE_ID
```

`climate_entity` is optional when both entities follow the integration's standard
naming convention. Existing feature configurations remain valid. Reload the
browser after changing the resource URL. Every UI update must use a new resource
filename; replacing the content at a cached URL is insufficient in the mobile
app. If editing the storage resource registry over SSH, restart Home Assistant
to load the changed URL into its in-memory registry.

Back up the original files and resource registry before deployment. An upstream
integration update may overwrite the Python patch; check for upstream support
before reapplying it. To roll back, restore the original files and resource URL,
then restart Home Assistant and reload the browser.

## Validation

```sh
pytest -q tests/test_number.py tests/test_climate.py
node local-ui/test-fan-speed.cjs
```

The integration tests exercise Auto (both enum and integer 102), manual 100%,
40% and 30%, and switching from Auto to a manual value. The UI test exercises
Auto with both legacy 102 and corrected unknown state, the two distinct service
routes, manual speeds, invalid values, and off/unavailable controls. UI tests
use a minimal DOM stub; they do not verify browser layout or hardware behavior.
