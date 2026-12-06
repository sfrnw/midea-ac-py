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
      :host([hidden]) { display: none !important; }
      .caption, .manual, .buttons { display: flex; align-items: center; gap: 8px; }
      .caption { justify-content: flex-end; margin: 0 2px 5px;
        color: var(--secondary-text-color); font-size: var(--ha-font-size-s, 12px); }
      .speed, output { font-variant-numeric: tabular-nums; white-space: nowrap; }
      .manual { font-size: 12px; color: var(--secondary-text-color); }
      input {
        -webkit-appearance: none; appearance: none; flex: 1; min-width: 40px;
        width: 100%; height: 40px; margin: 0; border: 0; border-radius: 12px;
        cursor: pointer; touch-action: pan-y;
      }
      input::-webkit-slider-runnable-track { height: 40px; background: transparent; }
      input::-moz-range-track { height: 40px; background: transparent; }
      input::-webkit-slider-thumb {
        -webkit-appearance: none; width: 4px; height: 24px; margin-top: 8px;
        border: 0; border-radius: 2px; background: var(--primary-color);
      }
      input::-moz-range-thumb {
        width: 4px; height: 24px; border: 0; border-radius: 2px;
        background: var(--primary-color);
      }
      input:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
      input:disabled { opacity: .5; cursor: default; }
      button { min-height: 36px; border: 1px solid var(--divider-color);
        border-radius: 12px; background: var(--card-background-color);
        color: var(--primary-text-color); padding: 4px 16px; cursor: pointer; }
      button[aria-pressed="true"] { color: var(--primary-color);
        border-color: var(--primary-color); background: var(--secondary-background-color); }
      button:disabled { opacity: .5; cursor: default; }
      .buttons { margin-top: 6px; }
    `;
    const caption = document.createElement("div");
    caption.className = "caption";
    this.speed = document.createElement("span");
    this.speed.className = "speed";
    caption.append(this.speed);
    const manual = document.createElement("label");
    manual.className = "manual";
    this.slider = document.createElement("input");
    this.slider.type = "range";
    this.slider.min = "1";
    this.slider.max = "100";
    this.slider.step = "1";
    this.slider.value = "50";
    this.slider.setAttribute("aria-label", "Ручная скорость вентилятора");
    manual.append(this.slider);
    const buttons = document.createElement("div");
    buttons.className = "buttons";
    this.autoButton = document.createElement("button");
    this.autoButton.type = "button";
    this.autoButton.textContent = "Авто";
    buttons.append(this.autoButton);
    this.buttons = buttons;
    this.headerStyle = style.textContent;
    this.slider.addEventListener("input", () => {
      this.editing = true;
      this.speed.textContent = `${this.slider.value}%`;
      this.updateSliderFill();
    });
    this.slider.addEventListener("change", () => {
      this.editing = false;
      void this.setSpeed(Number(this.slider.value));
    });
    this.autoButton.addEventListener("click", () => void this.setAuto());
    for (const event of ["click", "pointerdown", "keydown"]) {
      this.shadowRoot.addEventListener(event, (e) => e.stopPropagation());
    }
    this.shadowRoot.append(style, caption, manual, buttons);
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
        position: "absolute", top: "10px", right: "12px", zIndex: "3",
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
    this.updateSpeed();
  }

  set hass(hass) {
    this.homeAssistant = hass;
    this.updateSpeed();
  }

  set color(color) {
    this.slider.style.accentColor = color;
  }

  async setAuto() {
    await this.performAction("climate", "set_fan_mode", {
      entity_id: this.climateEntity, fan_mode: "auto",
    });
  }

  async setSpeed(value) {
    if (!Number.isFinite(value) || value < Number(this.slider.min) || value > 100) return;
    await this.performAction("number", "set_value", { entity_id: this.entity, value });
  }

  async performAction(domain, service, data) {
    if (!this.homeAssistant || this.pending || this.slider.disabled) return;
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

  updateSliderFill() {
    const min = Number(this.slider.min);
    const fill = Math.max(0, Math.min(100, (Number(this.slider.value) - min) / (100 - min) * 100));
    this.slider.style.background = `linear-gradient(to right,
      color-mix(in srgb, var(--primary-color) 35%, var(--card-background-color)) ${fill}%,
      var(--secondary-background-color) ${fill}%)`;
  }

  updateSpeed() {
    const states = this.homeAssistant?.states;
    const number = states?.[this.entity];
    const climate = states?.[this.climateEntity];
    const mode = climate?.attributes.fan_mode;
    const auto = mode === "auto";
    const value = Number(number?.state);
    const manualSpeed = Number.isFinite(value) && value >= 1 && value <= 100;
    const online = climate && !["unknown", "unavailable"].includes(climate.state);
    const enabled = online && climate.state !== "off" && number && number.state !== "unavailable";
    if (!this.editing) this.speed.textContent = !online ? "Недоступно" : climate.state === "off" ? "Выключен"
      : auto ? "Авто" : manualSpeed ? `${value}%` : "Неизвестно";
    this.slider.min = String(number?.attributes.min ?? 1);
    this.slider.step = String(number?.attributes.step ?? 1);
    if (!this.editing && manualSpeed && !auto) {
      this.slider.value = String(value);
    }
    this.updateSliderFill();
    this.slider.disabled = this.autoButton.disabled = !enabled || !!this.pending;
    this.autoButton.setAttribute("aria-pressed", String(auto));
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
