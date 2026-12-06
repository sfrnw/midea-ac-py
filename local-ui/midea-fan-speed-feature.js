class MideaFanSpeedFeature extends HTMLElement {
  static getStubConfig() {
    return {
      type: "custom:midea-fan-speed-feature",
      entity: "number.midea_ac_153931629090868_fan_speed",
    };
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
      :host { display: block; }
      .speed {
        position: absolute; inset: 0; display: flex; align-items: center;
        justify-content: center; pointer-events: none; z-index: 1;
        color: var(--primary-text-color); font-size: var(--ha-font-size-s, 12px);
        font-weight: var(--ha-font-weight-medium, 500);
        font-variant-numeric: tabular-nums; white-space: nowrap;
      }
      ha-control-slider {
        --control-slider-color: var(--feature-color, var(--tile-color));
        --control-slider-background: var(--feature-color, var(--tile-color));
        --control-slider-background-opacity: 0.2;
        --control-slider-thickness: var(--feature-height, 40px);
        --control-slider-border-radius: var(--feature-border-radius, var(--ha-border-radius-md));
      }
      ha-control-slider[disabled] {
        --control-slider-color: var(--disabled-color);
        --control-slider-background: var(--disabled-color);
      }
      .auto { width: 64px; height: var(--feature-height, 40px);
        --control-button-border-radius: var(--ha-border-radius-md, 12px);
        --control-button-background-color: var(--disabled-color);
        --control-button-icon-color: var(--secondary-text-color);
        --control-button-background-opacity: 0.2;
      }
      .auto[aria-pressed="true"] {
        --control-button-background-color: var(--tile-color, var(--primary-color));
        --control-button-icon-color: var(--tile-color, var(--primary-color));
        --control-button-focus-color: var(--tile-color, var(--primary-color));
        --ha-ripple-color: var(--tile-color, var(--primary-color));
      }
    `;
    this.speed = document.createElement("span");
    this.speed.className = "speed";
    this.speed.slot = "background";
    this.speed.setAttribute("aria-hidden", "true");
    // Use the very same native control and styles as the original numeric-input feature.
    this.slider = document.createElement("ha-control-slider");
    this.slider.label = "Ручная скорость вентилятора";
    this.slider.tooltipMode = "never";
    this.slider.append(this.speed);
    this.slider.addEventListener("slider-moved", (event) => {
      const value = event.detail.value;
      if (!this.slider.disabled && Number.isFinite(value)) {
        this.speed.textContent = `${Math.max(this.minimumSpeed, Math.min(100, Math.round(value)))}%`;
      }
    });
    this.slider.addEventListener("value-changed", (event) => {
      event.stopPropagation();
      void this.setSpeed(Number(event.detail.value));
    });
    // Load the native numeric-input module, which registers ha-control-slider/button.
    this.nativeLoader = document.createElement("hui-card-feature");
    this.nativeLoader.feature = { type: "numeric-input", style: "slider" };
    this.nativeLoader.style.display = "none";
    this.nativeLoader.inert = true;
    this.nativeLoader.setAttribute("aria-hidden", "true");
    this.slider.setAttribute("aria-label", "Ручная скорость вентилятора");
    const buttons = document.createElement("div");
    buttons.className = "buttons";
    this.autoButton = document.createElement("ha-control-button");
    this.autoButton.textContent = "Авто";
    this.autoButton.className = "auto";
    buttons.append(this.autoButton);
    this.buttons = buttons;
    this.headerStyle = style.textContent;
    this.autoButton.addEventListener("click", () => void this.setAuto());
    for (const event of ["click", "pointerdown", "keydown"]) {
      this.shadowRoot.addEventListener(event, (e) => e.stopPropagation());
    }
    this.shadowRoot.append(style, this.slider, buttons, this.nativeLoader);
  }

  connectedCallback() {
    requestAnimationFrame(() => this.mountHeaderControl());
  }

  disconnectedCallback() {
    this.headerControl?.remove();
    if (this.headerInfo) this.headerInfo.style.paddingInlineEnd = this.originalInfoPadding;
  }

  mountHeaderControl() {
    let ancestor = this;
    while (ancestor && ancestor.localName !== "hui-tile-card") {
      ancestor = ancestor.parentElement || ancestor.getRootNode?.()?.host;
    }
    const card = ancestor?.shadowRoot?.querySelector("ha-card");
    const info = ancestor?.shadowRoot?.querySelector("ha-tile-info");
    if (!card || !info) return;
    if (!this.headerControl) {
      this.headerControl = document.createElement("span");
      const root = this.headerControl.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = this.headerStyle;
      root.append(style, this.autoButton);
      for (const event of ["click", "pointerdown", "keydown", "action"]) {
        this.headerControl.addEventListener(event, (e) => e.stopPropagation());
      }
      Object.assign(this.headerControl.style, {
        position: "absolute", top: "8px", right: "12px", zIndex: "3",
        pointerEvents: "auto",
      });
    }
    if (this.headerInfo !== info) {
      this.headerInfo = info;
      this.originalInfoPadding = info.style.paddingInlineEnd;
      info.style.paddingInlineEnd = "80px";
    }
    if (this.headerControl.parentNode !== card) card.append(this.headerControl);
    this.buttons.hidden = true;
    this.buttons.style.display = "none";
  }

  setConfig(config) {
    if (!config.entity?.startsWith("number.")) {
      throw new Error("A fan speed number entity is required");
    }
    this.entity = config.entity;
    this.climateEntity = config.climate_entity || config.entity.replace(/^number\./, "climate.").replace(/_fan_speed$/, "");
    this.nativeLoader.context = { entity_id: this.entity };
    this.updateSpeed();
  }

  set hass(hass) {
    this.homeAssistant = hass;
    this.updateSpeed();
  }

  set color(color) {
    this.nativeLoader.color = color;
  }

  async setAuto() {
    if (!this.autoAllowed) return;
    if (this.autoActive) {
      await this.setSpeed(this.lastManualSpeed ?? 40, true);
      return;
    }
    await this.performAction("climate", "set_fan_mode", {
      entity_id: this.climateEntity, fan_mode: "auto",
    });
  }

  async setSpeed(value, leaveAuto = false) {
    if (!this.manualAllowed || (this.autoActive && !leaveAuto)
      || !Number.isFinite(value) || value < this.minimumSpeed || value > 100) return;
    await this.performAction("number", "set_value", { entity_id: this.entity, value });
  }

  async performAction(domain, service, data) {
    if (!this.homeAssistant || this.pending || !this.deviceEnabled) return;
    this.pending = true;
    this.updateSpeed();
    try {
      await this.homeAssistant.callService(domain, service, data);
    } catch (error) {
      this.dispatchEvent(new CustomEvent("hass-notification", {
        detail: { message: "Не удалось изменить скорость вентилятора. Попробуйте ещё раз." },
        bubbles: true, composed: true,
      }));
    } finally {
      this.pending = false;
      this.updateSpeed();
    }
  }

  updateSpeed() {
    const hass = this.homeAssistant;
    const number = hass?.states[this.entity];
    const climate = hass?.states[this.climateEntity];
    const mode = climate?.state;
    const raw = Number(number?.state);
    const validManual = Number.isFinite(raw) && raw >= 1 && raw <= 100;
    if (validManual && climate?.attributes.fan_mode !== "auto") this.lastManualSpeed = raw;
    this.minimumSpeed = Math.max(1, Number(number?.attributes.min) || 1);
    this.deviceEnabled = !!climate && !["off", "unknown", "unavailable"].includes(mode)
      && !!number && number.state !== "unavailable";
    this.hidden = !this.deviceEnabled;
    this.style.display = this.deviceEnabled ? "block" : "none";
    this.autoAllowed = this.deviceEnabled && ["cool", "heat"].includes(mode)
      && !!climate.attributes.fan_modes?.includes("auto");
    this.manualAllowed = this.deviceEnabled && !["dry", "auto"].includes(mode);
    this.autoActive = climate?.attributes.fan_mode === "auto";
    this.speed.textContent = this.deviceEnabled && !this.autoActive && validManual ? `${raw}%` : "";
    const disabled = !this.manualAllowed || this.autoActive || !!this.pending;
    this.slider.inert = disabled;
    this.slider.disabled = disabled;
    this.slider.setAttribute("aria-disabled", String(disabled));
    this.slider.min = this.minimumSpeed;
    this.slider.max = 100;
    this.slider.step = Number(number?.attributes.step) || 1;
    this.slider.value = validManual && !this.autoActive ? raw : this.lastManualSpeed;
    this.slider.unit = "%";
    this.slider.locale = hass?.locale;
    if (hass) this.nativeLoader.hass = hass;
    this.autoButton.disabled = !this.autoAllowed || !!this.pending;
    this.autoButton.label = this.autoActive ? "Выключить автоматическую скорость" : "Включить автоматическую скорость";
    this.autoButton.setAttribute("aria-pressed", String(this.autoActive));
    this.autoButton.hidden = !climate?.attributes.fan_modes?.includes("auto");
    this.mountHeaderControl();
  }
}

if (!customElements.get("midea-fan-speed-feature")) {
  customElements.define("midea-fan-speed-feature", MideaFanSpeedFeature);
}
window.customCardFeatures = window.customCardFeatures || [];
window.customCardFeatures.push({
  type: "midea-fan-speed-feature",
  name: "Midea fan speed",
  supported: (state) => state?.entity_id?.startsWith("climate.midea_ac_"),
});
