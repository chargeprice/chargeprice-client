import { html, render } from 'lit-html';
import ViewBase from '../component/viewBase';
import { brandLogoTemplate, brandLogoUrl, initials, nameColor } from '../helper/brandLogo';
import { vehicleExtras, loadVehicleExtras } from '../helper/vehicleExtras';
import { isFavorite, toggleFavorite, onFavoritesChanged } from '../helper/favorites';

// Vehicle selection in three levels: brand -> model -> variant
export default class VehicleSelectionSidebar extends ViewBase {
  constructor(sidebar, depts) {
    super(depts);
    this.sidebar = sidebar;
    this.repoVehicle = depts.vehicle();
    this.analytics = depts.analytics();
    this.root = "vehicleSelectionContent";

    this.level = "brands";
    this.brands = [];
    this.models = [];
    this.selectedBrand = null;
    this.selectedModel = null;
    this.filterText = "";
    this.loading = false;
    this.error = false;
    onFavoritesChanged(()=>{ if(this.sidebar.currentSidebarContentKey == "vehicleSelection") this.rerender(); });
  }

  // The selected EV stays at the top, at every level
  selectedTemplate() {
    const v = this.currentVehicle();
    if(!v) return "";
    const photo = vehicleExtras(v).photo;
    const total = vehicleExtras(v).totalBatterySize;

    // Reduced: one line with the essentials (remembered in this browser)
    if(this.isSelectedCollapsed()) return html`
      <section class="ev-selected ev-selected-compact">
        ${brandLogoTemplate(v.brand)}
        <div class="ev-compact-text">
          <strong>${v.brand} ${v.model} ${v.variant || ""}</strong>
          <span>${[v.releaseYear, total ? `${total} kWh` : (v.usableBatterySize ? `${v.usableBatterySize} kWh` : null), v.dcMaxPower ? `DC ${v.dcMaxPower} kW` : null].filter(x=>x).join(" · ")}</span>
        </div>
        ${this.favoriteButton(v)}
        ${this.collapseButton(true)}
      </section>
    `;

    return html`
      <section class="ev-selected">
        ${this.collapseButton(false)}
        <div class="ev-selected-photo ${photo ? "has-photo" : ""}">
          ${photo ? html`
            <img src="${photo.url}" alt="${v.brand} ${v.model} ${v.variant || ""}" referrerpolicy="no-referrer">
            <a class="ev-photo-credit" href="${photo.source}" target="_blank" rel="noopener noreferrer">${this.t("evPhoto")}: ${photo.credit}, ${photo.license}</a>
          ` : html`
            <i class="fa fa-car-side" aria-hidden="true"></i>
            <span class="poi-hero-note"><i class="fa fa-camera"></i> ${this.t("poiPhotoSoon")}</span>
          `}
          ${this.favoriteButton(v)}
        </div>
        <div class="ev-selected-head">
          ${brandLogoTemplate(v.brand)}
          <div><small>${this.t("evSelected")}</small><strong>${v.brand} ${v.model}</strong>
            <span>${[v.variant, v.releaseYear].filter(x=>x).join(" · ")}</span></div>
        </div>
        ${this.specsTemplate(v)}
      </section>
    `;
  }

  collapseButton(collapsed) {
    const label = this.t(collapsed ? "evExpand" : "evCollapse");
    return html`<button type="button" class="ev-collapse" aria-expanded="${!collapsed}" title="${label}" aria-label="${label}"
      @click="${e=>{ e.stopPropagation(); this.onToggleSelectedCollapsed(); }}"><i class="fa fa-chevron-${collapsed ? "down" : "up"}"></i></button>`;
  }

  isSelectedCollapsed() {
    try { return localStorage.getItem("cp-ev-selected-collapsed") === "1"; } catch(e) { return false; }
  }

  onToggleSelectedCollapsed() {
    try {
      if(this.isSelectedCollapsed()) localStorage.removeItem("cp-ev-selected-collapsed");
      else localStorage.setItem("cp-ev-selected-collapsed", "1");
    } catch(e) {}
    this.rerender();
  }

  specsTemplate(v) {
    const total = vehicleExtras(v).totalBatterySize;
    const spec = ([icon, label, value])=>html`
      <div class="ev-spec"><i class="fa ${icon}"></i><span><small>${label}</small>${value}</span></div>`;
    // Line 1: year, total battery, usable battery. Line 2: plugs. Line 3: consumption, range.
    const battery = [
      ["fa-calendar", this.t("evYear"), v.releaseYear],
      ["fa-car-battery", this.t("evBatteryTotal"), total ? `${total} kWh` : null],
      ["fa-battery-full", this.t("evBattery"), v.usableBatterySize ? `${v.usableBatterySize} kWh` : null]
    ].filter(s=>s[2]);
    const usage = [
      ["fa-gauge-high", this.t("evConsumption"), v.consumption ? `${v.consumption} kWh/100 km` : null],
      ["fa-road", this.t("evRange"), v.consumption && v.usableBatterySize ? `≈ ${Math.round(v.usableBatterySize / v.consumption * 100)} km` : null]
    ].filter(s=>s[2]);
    const charging = this.chargingText(v);
    return html`<div class="ev-specs">
      ${battery.map(spec)}
      ${charging ? html`<div class="ev-spec ev-spec-wide"><i class="fa fa-charging-station"></i><span><small>${this.t("evPortsPower")}</small>${charging}</span></div>` : ""}
      ${usage.map(spec)}
    </div>`;
  }

  // Plugs with their power on one line, e.g. "Type 2 · AC 11 kW (3~)  |  CCS · DC 239 kW"
  chargingText(v) {
    const plug = p=>p.replace(/_/g, " ").replace(/^type(\d)/, "Type $1").replace(/^ccs/, "CCS").replace(/^tesla ccs/, "Tesla CCS").replace(/^chademo/, "CHAdeMO");
    const parts = [];
    if(v.acMaxPower) parts.push(`${(v.acPorts || []).map(plug).join(", ") || "AC"} · AC ${v.acMaxPower} kW${v.acPhases ? ` (${v.acPhases}~)` : ""}`);
    if(v.dcMaxPower) parts.push(`${(v.dcChargePorts || []).map(plug).join(", ") || "DC"} · DC ${v.dcMaxPower} kW`);
    return parts.join("  |  ");
  }

  favoriteButton(v) {
    const favorite = isFavorite("evs", v.id);
    const label = this.t(favorite ? "favRemove" : "favAdd");
    return html`<button type="button" class="fav-heart ${favorite ? "active" : ""}" aria-pressed="${favorite}" title="${label}" aria-label="${label}"
      @click="${e=>{ e.stopPropagation(); toggleFavorite("evs", { id: v.id, brand: v.brand, model: v.model, variant: v.variant, releaseYear: v.releaseYear, usableBatterySize: v.usableBatterySize }); }}"><i class="fa fa-heart"></i></button>`;
  }

  // e.g. "2019–2024", "58–77 kWh"
  rangeText(values, unit = "") {
    const list = values.filter(v=>v);
    if(list.length == 0) return null;
    const min = Math.min(...list), max = Math.max(...list);
    return (min == max ? `${min}` : `${min}–${max}`) + unit;
  }

  template() {
    return html`
      ${this.selectedTemplate()}
      <div class="w3-padding">
        ${this.level == "models" ? this.backButtonTemplate(this.t("vehicleSelectionBackToBrands"), ()=>this.showBrands()) : ""}
        ${this.level == "variants" ? this.backButtonTemplate(this.t("vehicleSelectionBackToModels"), ()=>this.showModels(this.selectedBrand)) : ""}

        ${this.level != "brands" ? this.brandBannerTemplate() : ""}

        ${this.level != "variants" ? html`
          <input
            .value="${this.filterText}"
            @input="${(e)=>this.onFilterChanged(e.target.value)}"
            placeholder="${this.t(this.level == "brands" ? "vehicleSelectionSearchBrand" : "vehicleSelectionSearchModel")}"
            class="w3-input w3-border vehicle-selection-search"/>
        ` : ""}
      </div>

      ${this.loading ? html`<div class="w3-center w3-padding"><i class="fa fa-spinner fa-spin"></i></div>` : ""}
      ${this.error ? html`<p class="w3-container w3-text-red">${this.t("vehicleSelectionError")}</p>` : ""}

      ${!this.loading && !this.error ? this.listTemplate() : ""}

      <div class="w3-container w3-padding-16 w3-center">
        <button type="button" class="w3-btn report-wrong-price-btn" @click="${()=>this.onReportMissingVehicle()}">
          <i class="fa fa-flag"></i> ${this.t("fbReportMissingVehicleHeader")}
        </button>
      </div>
    `;
  }

  backButtonTemplate(text, action) {
    return html`
      <button @click="${action}" class="w3-button w3-light-grey w3-small w3-round vehicle-selection-back">
        <i class="fa fa-chevron-left"></i> ${text}
      </button>
    `;
  }

  // Brand page: big logo banner above the list (models, then the variants of a model)
  brandBannerTemplate() {
    const brand = this.selectedBrand;
    const versions = this.models.reduce((sum, m)=>sum + m.vehicles.length, 0);
    // "1 model" / "2 models"
    const count = (key, n)=>this.sf(this.t(n == 1 ? key + "One" : key), n);
    const sub = this.level == "models" ?
      `${count("evModelCount", this.models.length)} · ${count("evVersionCount", versions)}` :
      count("evVersionCount", this.selectedModel.vehicles.length);
    const url = brandLogoUrl(brand.name);
    return html`
      <div class="ev-brand-banner">
        <div class="ev-brand-banner-logo ${url ? "" : "no-logo"}" style="${url ? "" : `background: ${nameColor(brand.name)}`}">
          ${url ? html`<img src="${url}" alt="${brand.name}" referrerpolicy="no-referrer">` : html`<span>${initials(brand.name)}</span>`}
        </div>
        <div class="ev-brand-banner-text">
          <h2 class="header-font">${this.headingText()}</h2>
          ${this.loading ? "" : html`<span>${sub}</span>`}
        </div>
      </div>
    `;
  }

  headingText() {
    if(this.level == "models") return this.selectedBrand.name;
    return `${this.selectedBrand.name} ${this.selectedModel.name}`;
  }

  listTemplate() {
    switch(this.level) {
      case "brands": return this.brandsTemplate();
      case "models": return this.modelsTemplate();
      default: return this.variantsTemplate();
    }
  }

  brandsTemplate() {
    const current = this.currentVehicle();
    return html`
      <div class="vehicle-selection-list">
        ${this.filter(this.brands, b=>b.name).map(brand=>html`
          <div @click="${()=>this.showModels(brand)}" class="price-flex-container price-row cp-clickable vehicle-selection-row vehicle-selection-brand-row">
            ${brandLogoTemplate(brand.name)}
            <span class="vehicle-selection-name">${brand.name}</span>
            ${current && current.brandId == brand.id ? html`<i class="fa fa-check pc-main-text"></i>` : ""}
            <i class="fa fa-chevron-right vehicle-selection-chevron"></i>
          </div>
        `)}
      </div>
    `;
  }

  // Small photo of the model in the list (car icon without photo)
  modelThumbTemplate(model) {
    const photo = vehicleExtras(model.vehicles[0]).photo;
    return html`<span class="ev-model-thumb">${photo ?
      html`<img src="${photo.url}" alt="" loading="lazy" referrerpolicy="no-referrer">` :
      html`<i class="fa fa-car-side" aria-hidden="true"></i>`}</span>`;
  }

  modelsTemplate() {
    const current = this.currentVehicle();
    return html`
      <div class="vehicle-selection-list">
        ${this.filter(this.models, m=>m.name).map(model=>html`
          <div @click="${()=>this.showVariants(model)}" class="price-flex-container price-row cp-clickable vehicle-selection-row">
            ${this.modelThumbTemplate(model)}
            <span class="vehicle-selection-name">${model.name}
              <small class="ev-model-info">${[this.rangeText(model.vehicles.map(v=>v.releaseYear)), this.rangeText(model.vehicles.map(v=>v.usableBatterySize), " kWh"), this.rangeText(model.vehicles.map(v=>v.dcMaxPower), " kW DC")].filter(x=>x).join(" · ")}</small></span>
            ${current && model.vehicles.some(v=>v.id == current.id) ? html`<i class="fa fa-check pc-main-text"></i>` : ""}
            <span class="w3-small w3-text-dark-gray vehicle-selection-count">${model.vehicles.length}</span>
            <i class="fa fa-chevron-right vehicle-selection-chevron"></i>
          </div>
        `)}
      </div>
    `;
  }

  // Photo of the model at the top of each version (all versions of a model share the body)
  variantPhotoTemplate(v) {
    const photo = vehicleExtras(v).photo;
    if(!photo) return "";
    return html`
      <div class="ev-variant-photo">
        <img src="${photo.url}" alt="${v.brand} ${v.model}" loading="lazy" referrerpolicy="no-referrer">
        <a class="ev-photo-credit" href="${photo.source}" target="_blank" rel="noopener noreferrer" @click="${e=>e.stopPropagation()}">${this.t("evPhoto")}: ${photo.credit}, ${photo.license}</a>
      </div>`;
  }

  variantsTemplate() {
    const current = this.currentVehicle();
    return html`
      <div class="vehicle-selection-list">
        ${this.selectedModel.vehicles.map(v=>html`
          <div @click="${()=>this.selectVehicle(v)}" class="price-flex-container price-row cp-clickable vehicle-selection-row ${current && current.id == v.id ? "vehicle-selection-current" : ""}">
            <div class="vehicle-selection-variant">
              ${this.variantPhotoTemplate(v)}
              <div>${v.variant || v.model}</div>
              ${this.specsTemplate(v)}
            </div>
            ${this.favoriteButton(v)}
            ${current && current.id == v.id ? html`<i class="fa fa-check pc-main-text"></i>` : ""}
          </div>
        `)}
      </div>
      <div class="w3-container w3-small w3-margin-top">*${this.t("myVehicleBatteryInfo")}</div>
    `;
  }

  async open() {
    this.filterText = "";
    // The total batteries are shown as soon as they are loaded
    loadVehicleExtras().then(()=>{ if(this.sidebar.currentSidebarContentKey == "vehicleSelection") this.rerender(); });
    await this.showBrands();
  }

  async showBrands() {
    this.level = "brands";
    this.filterText = "";
    await this.load(async ()=>{ this.brands = await this.repoVehicle.brands(); });
  }

  async showModels(brand) {
    this.level = "models";
    this.selectedBrand = brand;
    this.filterText = "";
    await this.load(async ()=>{
      const vehicles = await this.repoVehicle.byBrand(brand.id);
      this.models = this.groupIntoModels(vehicles);
    });
  }

  showVariants(model) {
    this.level = "variants";
    this.selectedModel = model;
    this.rerender(true);
  }

  async load(func) {
    this.loading = true;
    this.error = false;
    this.rerender(true);

    try {
      await func();
    }
    catch(ex) {
      console.error(ex);
      this.error = true;
    }

    this.loading = false;
    this.rerender();
  }

  // One entry per model name, the release year is shown on the variants
  groupIntoModels(vehicles) {
    const groups = {};
    vehicles.forEach(v=>{
      if(!groups[v.model]) groups[v.model] = { name: v.model, vehicles: [] };
      groups[v.model].vehicles.push(v);
    });

    // Newest variants first, then by battery size
    return Object.values(groups)
      .map(g=>{ g.vehicles.sort((a,b)=>(b.releaseYear || 0) - (a.releaseYear || 0) || (a.usableBatterySize || 0) - (b.usableBatterySize || 0)); return g; })
      .sort((a,b)=>a.name.localeCompare(b.name));
  }

  filter(list, text) {
    const filterText = this.filterText.trim().toLowerCase();
    if(filterText.length == 0) return list;
    return list.filter(entry=>text(entry).toLowerCase().includes(filterText));
  }

  onFilterChanged(value) {
    this.filterText = value;
    this.rerender();
  }

  selectVehicle(vehicle) {
    this.analytics.log('event', 'vehicle_changed',{
      brand: vehicle.brand,
      model: vehicle.name,
      vehicle_id: vehicle.id
    });

    this.sidebar.myVehicle.vehicleChanged(vehicle);
    this.sidebar.close();
  }

  onReportMissingVehicle() {
    this.sidebar.feedback.missingVehicle();
  }

  currentVehicle() {
    return this.sidebar.myVehicle.getVehicle();
  }

  rerender(scrollToTop = false) {
    render(this.template(), this.getEl(this.root));
    if(scrollToTop) this.getEl("sidebar").scrollTop = 0;
    this.watchScroll();
  }

  // The selected EV stays pinned at the top to compare it with the list; once the list scrolls,
  // its photo is hidden to leave room for the list
  watchScroll() {
    const sidebar = this.getEl("sidebar");
    const update = ()=>{
      const block = this.getEl(this.root).querySelector(".ev-selected");
      if(block) block.classList.toggle("ev-stuck", sidebar.scrollTop > 40);
    };
    if(!this.scrollWatched){
      this.scrollWatched = true;
      sidebar.addEventListener("scroll", ()=>{ if(this.sidebar.currentSidebarContentKey == "vehicleSelection") update(); }, { passive: true });
    }
    update();
  }
}
