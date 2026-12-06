class MideaFanSpeedFeature extends HTMLElement {
  static getStubConfig() {
    return {
      type: "custom:midea-fan-speed-feature",
      entity: "number.midea_ac_153931629090868_fan_speed",
      label: "Скорость вентилятора",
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
      .caption { justify-content: space-between; margin: 0 2px 5px;
        color: var(--secondary-text-color); font-size: var(--ha-font-size-s, 12px); }
      .speed, output { font-variant-numeric: tabular-nums; white-space: nowrap; }
      .manual { font-size: 12px; color: var(--secondary-text-color); }
      input { flex: 1; min-width: 40px; accent-color: var(--primary-color); }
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
    this.label = document.createElement("span");
    this.speed = document.createElement("span");
    this.speed.className = "speed";
    caption.append(this.label, this.speed);
    const manual = document.createElement("label");
    manual.className = "manual";
    const manualLabel = document.createElement("span");
    manualLabel.textContent = "Задать скорость";
    this.slider = document.createElement("input");
    this.slider.type = "range";
    this.slider.min = "1";
    this.slider.max = "100";
    this.slider.step = "1";
    this.slider.value = "50";
    this.slider.setAttribute("aria-label", "Ручная скорость вентилятора");
    this.selectedSpeed = document.createElement("output");
    this.selectedSpeed.textContent = "50%";
    manual.append(manualLabel, this.slider, this.selectedSpeed);
    const buttons = document.createElement("div");
    buttons.className = "buttons";
    this.autoButton = document.createElement("button");
    this.autoButton.type = "button";
    this.autoButton.textContent = "Авто";
    this.maxButton = document.createElement("button");
    this.maxButton.type = "button";
    this.maxButton.textContent = "100%";
    buttons.append(this.autoButton, this.maxButton);
    this.slider.addEventListener("input", () => {
      this.editing = true;
      this.selectedSpeed.textContent = `${this.slider.value}%`;
    });
    this.slider.addEventListener("change", () => {
      this.editing = false;
      void this.setSpeed(Number(this.slider.value));
    });
    this.autoButton.addEventListener("click", () => void this.setAuto());
    this.maxButton.addEventListener("click", () => void this.setSpeed(100));
    for (const event of ["click", "pointerdown", "keydown"]) {
      this.shadowRoot.addEventListener(event, (e) => e.stopPropagation());
    }
    this.shadowRoot.append(style, caption, manual, buttons);
  }

  setConfig(config) {
    if (!config.entity?.startsWith("number.")) {
      throw new Error("A fan speed number entity is required");
    }
    this.entity = config.entity;
    this.climateEntity = config.climate_entity || config.entity.replace(/^number\./, "climate.").replace(/_fan_speed$/, "");
    this.label.textContent = config.label || "Скорость вентилятора";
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
    this.speed.textContent = !online ? "Недоступно" : climate.state === "off" ? "Выключен"
      : auto ? "Авто" : manualSpeed ? `${value}%` : "Неизвестно";
    this.slider.min = String(number?.attributes.min ?? 1);
    this.slider.step = String(number?.attributes.step ?? 1);
    if (!this.editing && manualSpeed && !auto) {
      this.slider.value = String(value);
      this.selectedSpeed.textContent = `${value}%`;
    }
    this.slider.disabled = this.autoButton.disabled = this.maxButton.disabled = !enabled || !!this.pending;
    this.autoButton.setAttribute("aria-pressed", String(auto));
    this.autoButton.hidden = !climate?.attributes.fan_modes?.includes("auto");
    this.maxButton.setAttribute("aria-pressed", String(!auto && manualSpeed && value === 100));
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
