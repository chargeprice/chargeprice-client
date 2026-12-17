import { html, render } from 'lit';
import ViewBase from '../component/viewBase';
import FACILITIES from '../helper/facilities';
import PremiumGate from '../component/premiumGate';
import GenericList from '../modal/genericList';
import { brandLogoTemplate } from '../helper/brandLogo';
import { getMapFilters, setMapFilter, resetMapFilters, activeMapFilterCount } from '../helper/mapFilters';
import 'nouislider/dist/nouislider.css';

// Upper end of the price filter per kWh, where it is not 1.00
const MAX_PRICES = { SEK: 12, NOK: 12, DKK: 8, CZK: 25, HUF: 400, PLN: 5, RON: 5, ISK: 150, BGN: 2 };

export default class SettingsSidebar extends ViewBase {
  constructor(depts, userSettings) {
    super(depts);
    this.depts = depts;
    this.analytics = depts.analytics();
    this.settingsPrimitive = depts.settingsPrimitive();
    this.themeLoader = depts.themeLoader();
    this.currency = depts.currency();
    this.selectedMinPower = 0;
    this.userSettings = userSettings;
    this.premiumGate = new PremiumGate(depts, userSettings);
    this.selectedFacilities = [];
  }

  template(){
    return html`
    <div id="vehicleInfo" class="w3-margin-bottom"></div>
    ${this.walletCardTemplate()}

    <label class="settings-section-header w3-margin-bottom w3-margin-top"><i class="fa fa-filter"></i> <span class="price-section-title">${this.t("mapFilter")}</span></label>

    <div id="filterSummary"></div>

    <details class="filter-group" open>
      <summary><i class="fa fa-bolt"></i> ${this.t("filterPower")}</summary>
      <div class="filter-body">
        <div id="powerSliderInfo" ></div>
        <div class="w3-small">${this.t("zoomLevelDependentStation")}</div>
        <div class="w3-row w3-margin-top" id="powerSlider"></div>
        <div id="currentFilter"></div>
      </div>
    </details>
    <details class="filter-group">
      <summary><i class="fa fa-tag"></i> ${this.t("filterPrices")}</summary>
      <div class="filter-body">
        <div id="priceFilter"></div>
        <div class="filter-label">${this.t("displayedCurrencyHeader")}</div>
        <div id="selectCurrency"></div>
      </div>
    </details>
    <details class="filter-group">
      <summary><i class="fa fa-wallet"></i> Wallet</summary>
      <div class="filter-body" id="walletFilter"></div>
    </details>
    <details class="filter-group">
      <summary><i class="fa fa-car"></i> ${this.t("filterEv")}</summary>
      <div class="filter-body" id="evFilter"></div>
    </details>
    <details class="filter-group">
      <summary><i class="fa fa-location-dot"></i> ${this.t("filterPoi")}</summary>
      <div class="filter-body">
        <div id="cpoFilter" class="w3-margin-bottom"></div>
        <div id="poiFilter"></div>
        <div class="filter-label">${this.t("facilitiesHeader")}</div>
        <div id="facilitiesFilter"></div>
      </div>
    </details>
    <div style="height: 16px"></div>
    `;
  }

  // ---------- Extra map filters ----------

  switchTemplate(key, label, text, premium = false){
    const on = getMapFilters()[key];
    return html`
      <label class="filter-switch">
        <span>${label}${premium && this.premiumGate.isRestricted() ? html` <i class="fa fa-star premium-star-inline"></i>` : ""}${text ? html`<small>${text}</small>` : ""}</span>
        <span class="cp-switch">
          <input type="checkbox" role="switch" .checked="${on}" @change="${e=>this.onFilter(key, e.target.checked, premium)}">
          <span class="cp-switch-track"><span class="cp-switch-thumb"></span></span>
        </span>
      </label>`;
  }

  chipsTemplate(key, entries){
    const value = getMapFilters()[key];
    return html`<div class="filter-chips">${entries.map(([id, label])=>html`
      <button type="button" class="filter-chip ${value === id ? "active" : ""}" aria-pressed="${value === id}" @click="${()=>this.onFilter(key, id)}">${label}</button>`)}</div>`;
  }

  priceFilterTemplate(){
    const { maxPrice } = getMapFilters();
    const currency = this.currency.getDisplayedCurrency();
    const limit = MAX_PRICES[currency] || 1;
    const value = maxPrice == null ? limit : maxPrice;
    return html`
      <div class="filter-label">${this.t("filterMaxPrice")}${this.premiumGate.isRestricted() ? html` <i class="fa fa-star premium-star-inline"></i>` : ""}:
        <strong>${maxPrice == null ? this.t("filterNoLimit") : `${maxPrice.toFixed(2)} ${currency}/kWh`}</strong></div>
      <input type="range" class="filter-range" aria-label="${this.t("filterMaxPrice")}" min="${limit / 20}" max="${limit}" step="${limit / 20}" .value="${String(value)}"
        @change="${e=>this.onFilter("maxPrice", parseFloat(e.target.value) >= limit ? null : Math.round(parseFloat(e.target.value) * 100) / 100, true)}">
      <small class="filter-note">${this.t("filterPriceNote")}</small>`;
  }

  renderMapFilters(){
    const count = activeMapFilterCount();
    render(count > 0 ? html`<div class="filter-summary"><span>${this.sf(this.t("filterActive"), count)}</span>
      <button type="button" @click="${()=>this.onResetFilters()}"><i class="fa fa-rotate-left"></i> ${this.t("filterReset")}</button></div>` : "", this.getEl("filterSummary"));
    render(this.chipsTemplate("current", [["all", "AC + DC"], ["ac", "AC"], ["dc", "DC"]]), this.getEl("currentFilter"));
    render(this.priceFilterTemplate(), this.getEl("priceFilter"));
    const walletEmpty = this.sidebar && this.sidebar.manageMyTariffs.myTariffIds.length == 0;
    render(html`${this.switchTemplate("walletOnly", this.t("filterWalletOnly"), this.t("filterWalletText"), true)}
      ${walletEmpty ? html`<small class="filter-note"><i class="fa fa-triangle-exclamation"></i> ${this.t("filterWalletEmpty")}</small>` : ""}`, this.getEl("walletFilter"));
    render(this.switchTemplate("evOnly", this.t("filterEvOnly"), this.t("filterEvText")), this.getEl("evFilter"));
    render(html`
      <div class="filter-label">${this.t("filterMinPoints")}</div>
      ${this.chipsTemplate("minPoints", [[1, "1+"], [2, "2+"], [4, "4+"], [8, "8+"]])}
      ${this.switchTemplate("freeParking", this.t("freeParking"))}
      ${this.switchTemplate("freeCharging", this.t("freeCharging"))}`, this.getEl("poiFilter"));
  }

  onFilter(key, value, premium = false){
    if(premium && this.premiumGate.isRestricted()){
      this.renderMapFilters();
      // The control already moved: put it back
      this.getEl("settingsContent").querySelectorAll("#walletFilter input").forEach(el=>{ el.checked = getMapFilters().walletOnly; });
      const range = this.getEl("settingsContent").querySelector(".filter-range");
      if(range) range.value = range.max;
      this.premiumGate.showPremiumScreen("map_filter");
      return;
    }
    setMapFilter(key, value);
    this.analytics.log('event', 'map_filter_changed', { filter: key });
    this.renderMapFilters();
    this.sidebar.optionsChanged();
  }

  onResetFilters(){
    resetMapFilters();
    this.renderMapFilters();
    // lit does not reset a control the user moved to another value
    const range = this.getEl("settingsContent").querySelector(".filter-range");
    if(range) range.value = range.max;
    this.sidebar.optionsChanged();
  }

  vehicleInfoTempl(){
    const vehicle = this.sidebar.myVehicle.getVehicle();
    if(!vehicle) return "";

    return html`
      <div class="vehicle-card cp-clickable" @click="${()=>this.sidebar.myVehicle.changeVehicle()}">
        ${brandLogoTemplate(vehicle.brand)}
        <div class="vehicle-card-text">
          <div class="vehicle-card-name">${vehicle.brand} ${vehicle.model}</div>
          ${this.variantText(vehicle) ? html`<div class="w3-small w3-text-dark-gray">${this.variantText(vehicle)}</div>` : ""}
        </div>
        <i class="fa fa-pencil vehicle-card-edit"></i>
      </div>
    `;
  }

  walletCardTemplate(){
    return html`
      <div class="vehicle-card cp-clickable" @click="${()=>this.onOpenWallet()}">
        <div class="vehicle-card-icon pc-main"><i class="fa fa-wallet"></i></div>
        <div class="vehicle-card-text">
          <div class="vehicle-card-name">${this.t("myTariffs")}</div>
          <div class="w3-small w3-text-dark-gray">${this.t("manageMyTariffsLink")}</div>
        </div>
        <i class="fa fa-pencil vehicle-card-edit"></i>
      </div>
    `;
  }

  onOpenWallet(){
    this.analytics.log('event', 'wallet_opened', { source: "settings" });
    this.sidebar.showMyTariffs();
  }

  variantText(vehicle){
    return [vehicle.variant, vehicle.releaseYear ? `(${vehicle.releaseYear})` : null].filter(v=>v).join(" ");
  }

  cpoFilterTemplate(){
    const selectedCpos = this.sidebar ? this.sidebar.cpoFilter.getSelectedCpos() : [];

    return html`
      <div class="vehicle-card cp-clickable" @click="${()=>this.onOpenCpoFilter()}">
        <div class="vehicle-card-icon pc-main"><i class="fa fa-charging-station"></i></div>
        <div class="vehicle-card-text">
          <div class="vehicle-card-name">${this.t("cpoFilterHeader")}</div>
          <div class="w3-small w3-text-dark-gray">${selectedCpos.length == 0 ? this.t("cpoFilterAll") : selectedCpos.map(c=>c.name).join(", ")}</div>
        </div>
        <i class="fa fa-pencil vehicle-card-edit"></i>
      </div>
    `;
  }

  onOpenCpoFilter(){
    this.sidebar.open("cpoFilter");
  }

  facilitiesTemplate(){
    return html`
      <div style="display:flex; flex-wrap:wrap; gap:8px;">
        ${FACILITIES.map(facility=>html`
          <span @click="${()=>this.onToggleFacility(facility.id)}"
            class="w3-tag w3-round cp-clickable ${this.selectedFacilities.includes(facility.id) ? "pc-secondary" : "w3-white w3-border"}"
            style="padding: 8px 10px;">
            <i class="fa fa-${facility.icon}"></i> ${this.t('facility_'+facility.id)}
          </span>
        `)}
      </div>
    `;
  }

  currencyTemplate(){
    return html`
      <span @click="${()=>this.onChangeCurrency()}" class="w3-tag w3-round cp-clickable w3-white w3-border" style="padding: 8px 10px;">
        <i class="fa fa-money"></i> ${this.currency.getDisplayedCurrency()}
      </span>
    `;
  }

  render(){
    render(this.template(),this.getEl("settingsContent"));
    this.loadModel();
    this.initPowerSlider();
    this.rerenderCpoFilter();
    this.rerenderFacilities();
    this.rerenderCurrency();
    this.renderMapFilters();
  }

  powerValueTemplate(){
    const powerStringValue = parseInt(this.selectedMinPower)==this.selectedMinPower ? parseInt(this.selectedMinPower) : this.selectedMinPower;
    if(this.selectedMinPower==0) return html`${this.t("minPowerInfoAny")}`;
    return html`${this.sf(this.t("minPowerInfo"),powerStringValue)}`;
  }

  initPowerSlider(){
    const slider = document.getElementById('powerSlider');
    noUiSlider.create(slider, {
      start: [this.selectedMinPower],
      connect: 'upper',
      snap: true,
      range: { min: 0,max: 350 },
      range: {
        'min': 0,
        '10%': 3.7,
        '20%': 11,
        '30%': 22,
        '40%': 43,
        '50%': 50,
        '60%': 75,
        '70%': 100,
        '80%': 150,
        '90%': 300,
        'max': 500,
      },
      pips: {
        mode: 'positions',
        values: [0, 20, 30, 50, 70, 90, 100],
        density: 10,
        stepped: true
      }
    });

    slider.noUiSlider.on('update', (values)=>{
      this.selectedMinPower = values[0];
      // Same power classes as the map key: < 50 kW, < 150 kW, >= 150 kW
      const power = parseFloat(values[0]);
      slider.dataset.powerClass = power >= 150 ? "high" : power >= 50 ? "mid" : "low";
      render(this.powerValueTemplate(),document.getElementById("powerSliderInfo"));
    });

    slider.noUiSlider.on('end', ()=>this.onOptionsChanged("connector_speed"));
  }

  renderVehicleInfo(){
    render(this.vehicleInfoTempl(),this.getEl("vehicleInfo"));
  }

  onOptionsChanged(trackingKey){
    this.saveModel();

    if(trackingKey) this.trackChange(trackingKey);

    this.sidebar.optionsChanged();
  }

  inject(sidebar){
    this.sidebar = sidebar;
    this.sidebar.settingsView = this;
    this.renderMapFilters();

    this.sidebar.myVehicle.onChanged(()=>this.renderVehicleInfo());
    this.renderVehicleInfo();

    this.sidebar.cpoFilter.onChanged(()=>{
      this.rerenderCpoFilter();
      this.sidebar.optionsChanged();
    });
    this.rerenderCpoFilter();
  }

  rerenderCpoFilter(){
    render(this.cpoFilterTemplate(),this.getEl("cpoFilter"));
  }

  onToggleFacility(facilityId){
    if(this.selectedFacilities.includes(facilityId)){
      this.selectedFacilities = this.selectedFacilities.filter(f=>f!=facilityId);
    }
    else {
      this.selectedFacilities = this.selectedFacilities.concat([facilityId]);
    }

    this.rerenderFacilities();
    this.sidebar.optionsChanged();
  }

  rerenderFacilities(){
    render(this.facilitiesTemplate(),this.getEl("facilitiesFilter"));
  }

  onChangeCurrency(){
    new GenericList(this.depts).show(
      {
        items: this.currency.getAvailableCurrencies(),
        header: this.t("displayedCurrencyHeader"),
        convert: i => i,
        narrow: true
      },(c)=>this.currencyChanged(c));
  }

  currencyChanged(value){
    this.currency.changeCurrency(value);
    // The limit of the price filter was in the old currency
    setMapFilter("maxPrice", null);
    this.renderMapFilters();
    this.sidebar.optionsChanged();
    this.analytics.log('event', 'currency_changed',{new_value: value});
    this.rerenderCurrency();
  }

  rerenderCurrency(){
    render(this.currencyTemplate(),this.getEl("selectCurrency"));
  }

  getModel(){
    return {
      minPower: this.selectedMinPower,
      facilities: this.selectedFacilities,
      isPro: this.userSettings.isPro,
      isMobilePremium: this.userSettings.isMobilePremium,
    }
  }

  loadModel(){
    this.selectedMinPower = this.settingsPrimitive.getFloat("minPower",3.7);
  }

  saveModel(){
    this.settingsPrimitive.setFloat("minPower", this.selectedMinPower);
  }

  trackChange(trackingKey){
    const model = this.getModel();
    switch(trackingKey){
      case "connector_speed":
        this.analytics.log('event', trackingKey,{new_value: parseInt(model.minPower)});
        break;
    }
  }
}

