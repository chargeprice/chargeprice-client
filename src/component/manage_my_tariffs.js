import { html, render } from 'lit-html';

import ViewBase from './viewBase';
import { initials, nameColor } from '../helper/brandLogo';
import UpdateUserSettings from '../useCase/updateUserSettings';

// 1,500+ tariffs: only this many are drawn at once
const PAGE_SIZE = 60;

export default class ManageMyTariffs extends ViewBase{
  constructor(sidebar,depts, userSettings) {
    super(depts);
    this.sidebar = sidebar;
    this.depts = depts;
    this.analytics = depts.analytics();
    this.repoTariff = depts.tariff();
    this.allTariffs = [];
    this.myTariffIds = [];
    this.myTariffs = [];
    this.initializeTariffs(userSettings);
    this.sortedTariffs = [];
    this.filterText = "";
    this.category = "all";
    this.shownCount = PAGE_SIZE;
    this.theme = depts.themeLoader().getCurrentThemeConfig();
  }

  template(tariffs){
    const mine = this.allTariffs.filter(t=>this.myTariffIds.includes(t.id));
    const myShown = tariffs.filter(t=>this.myTariffIds.includes(t.id));
    const others = tariffs.filter(t=>!this.myTariffIds.includes(t.id) && this.matchesCategory(t));
    const categories = [["all", "walletAll"], ["nofee", "walletNoFee"], ["direct", "walletDirect"], ["customers", "walletCustomers"]];
    return html`
      <div class="wallet-hero">
        <div class="wallet-hero-icon"><i class="fa fa-wallet"></i></div>
        <div class="wallet-hero-text"><small>${this.t("myTariffs")}</small><strong>${this.sf(this.t("walletCount"), mine.length)}</strong></div>
        <div class="wallet-hero-fee"><small>${this.t("walletMonthly")}</small><strong>${this.monthlyTotal(mine)}</strong></div>
      </div>

      <div class="w3-padding">
        <div class="w3-small w3-margin-bottom">${this.t("manageMyTariffsDescription")}</div>
        <input @input="${(e)=>this.onFilterList(e.target.value)}" .value="${this.filterText}" placeholder="${this.t("searchPlaceholder")}" class="w3-input w3-border"/>
      </div>

      <div id="charge-card-list">
        ${myShown.length > 0 ? html`
          <div class="price-section-title wallet-section">${this.t("walletMine")} (${myShown.length})</div>
          ${myShown.map(t=>this.cardTemplate(t, true))}
        ` : ""}

        <div class="price-section-title wallet-section">${this.t("walletOthers")} (${others.length})</div>
        <div class="filter-chips wallet-chips">
          ${categories.map(([id, key])=>html`<button type="button" class="filter-chip ${this.category == id ? "active" : ""}" aria-pressed="${this.category == id}" @click="${()=>this.onCategory(id)}">${this.t(key)}</button>`)}
        </div>
        ${others.slice(0, this.shownCount).map(t=>this.cardTemplate(t, false))}
        ${others.length > this.shownCount ? html`
          <button type="button" class="w3-btn account-btn-secondary wallet-more" @click="${()=>this.onShowMore()}">${this.t("walletMore")} (${others.length - this.shownCount})</button>` : ""}
        ${others.length == 0 ? html`<p class="w3-center w3-text-gray">${this.t("walletNone")}</p>` : ""}
      </div>
    `;
  }

  // One charging card: EMP logo (or initials), name, provider, fee, countries
  cardTemplate(tariff, selected){
    const highlighted = this.isHighlighted(tariff);
    const title = tariff.name || tariff.provider;
    const countries = tariff.supportedCountries || [];
    return html`
      <div class="emp-card ${selected ? "selected" : ""} ${highlighted ? "promoted" : ""}">
        <span class="emp-logo" style="background: ${highlighted ? tariff.branding.background_color : nameColor(tariff.provider)}; color: ${highlighted ? tariff.branding.text_color : "#fff"}">
          ${highlighted && tariff.branding.logo_url ? html`<img src="${tariff.branding.logo_url}" alt="">` : initials(tariff.provider)}
        </span>
        <div class="emp-text">
          <strong>${title}</strong>
          ${title != tariff.provider ? html`<span>${tariff.provider}</span>` : ""}
          <div class="emp-badges">
            <span class="emp-badge ${tariff.totalMonthlyFee > 0 ? "fee" : "free"}">${tariff.totalMonthlyFee > 0 ? `${this.h().dec(tariff.totalMonthlyFee)} ${tariff.currency} / ${this.t("month")}` : this.t("walletNoFee")}</span>
            ${tariff.isDirectPayment ? html`<span class="emp-badge">${this.t("walletDirect")}</span>` : ""}
            ${tariff.providerCustomerOnly ? html`<span class="emp-badge">${this.t("providerCustomerOnly")}</span>` : ""}
            ${tariff.existingCustomerOnly ? html`<span class="emp-badge">${this.t("walletExisting")}</span>` : ""}
            ${countries.length > 0 ? html`<span class="emp-badge" title="${countries.join(", ")}"><i class="fa fa-earth-europe"></i> ${countries.length <= 3 ? countries.join(", ") : this.sf(this.t("walletCountries"), countries.length)}</span>` : ""}
          </div>
        </div>
        ${selected ?
          html`<button type="button" class="emp-action remove" title="${this.t("manageMyTariffsRemove")}" aria-label="${this.t("manageMyTariffsRemove")}: ${title}" @click="${()=>this.onRemove(tariff)}"><i class="fa fa-trash"></i></button>` :
          html`<button type="button" class="emp-action add" title="${this.t("manageMyTariffsSelect")}" aria-label="${this.t("manageMyTariffsSelect")}: ${title}" @click="${()=>this.onAdd(tariff)}"><i class="fa ${this.sidebar.premiumGate.isRestricted() ? "fa-star" : "fa-plus"}"></i></button>`}
      </div>
    `;
  }

  // Monthly fees per currency, they can't be added across currencies
  monthlyTotal(tariffs){
    const totals = {};
    tariffs.filter(t=>t.totalMonthlyFee > 0).forEach(t=>{ totals[t.currency] = (totals[t.currency] || 0) + t.totalMonthlyFee; });
    const parts = Object.keys(totals).map(c=>`${this.h().dec(totals[c])} ${c}`);
    return parts.length > 0 ? parts.join(" + ") : "0";
  }

  matchesCategory(tariff){
    switch(this.category){
      case "nofee": return !(tariff.totalMonthlyFee > 0);
      case "direct": return tariff.isDirectPayment;
      case "customers": return tariff.providerCustomerOnly;
      default: return true;
    }
  }

  onCategory(id){
    this.category = id;
    this.shownCount = PAGE_SIZE;
    this.render();
  }

  onShowMore(){
    this.shownCount += PAGE_SIZE;
    this.render();
  }

  async render(){
    await this.ensureAllTariffsLoaded();
    const filteredTariffs = this.filterAndSortTariffs(this.filterText, this.allTariffs, this.myTariffIds)

    render(this.template(filteredTariffs),this.getEl("manageMyTariffsContent"));
  }

  onFilterList(filterText){
    this.filterText=filterText.toLowerCase();
    this.shownCount = PAGE_SIZE;
    this.render();
  }

  async onAdd(tariff) {
    // Adding tariffs to the wallet is a premium feature on the web (free in the mobile app)
    const premiumGate = this.sidebar.premiumGate;
    if(premiumGate.isRestricted()){
      premiumGate.showPremiumScreen("wallet_add");
      return;
    }

    if(this.myTariffIds.includes(tariff.id)) return;
    this.myTariffIds.push(tariff.id);

    this.analytics.log('event', 'my_subscription_added',{
      emp_name: tariff.provider,
      tariff_name: tariff.name,
      total_number: this.myTariffIds.length,
    });

    this.render();
    await this.saveToStorageAndUpdateMyTariffs();
  }

  async onRemove(tariff){
    this.myTariffIds = this.myTariffIds.filter(id=>id != tariff.id);
    this.render();
    await this.saveToStorageAndUpdateMyTariffs();
  }

  onBack(){
    this.sidebar.open("settings");
  }

  async ensureAllTariffsLoaded(){
    if(this.allTariffs.length>0) return;
    this.allTariffs = await this.repoTariff.where();
  }

  filterAndSortTariffs(filterText, allTariffs, myTariffIds){
    const indexedMyTariffs = myTariffIds.reduce((memo,t)=>{
      memo[t]=true;
      return memo;
    },{});

    const filteredTariffs  = filterText=="" ? allTariffs : allTariffs.filter(t=>{
      return (t.name || "").toLowerCase().includes(filterText) || (t.provider || "").toLowerCase().includes(filterText);
    });

    return filteredTariffs.sort((a,b)=>{

      const aMy = !!indexedMyTariffs[a.id];
      const bMy = !!indexedMyTariffs[b.id];

      const bF = this.isHighlighted(b);
      const aF = this.isHighlighted(a);

      if(aMy == bMy){
        if(bF == aF) return (a.name || a.provider).localeCompare(b.name || b.provider);
        else return bF - aF; // Show featured providers
      }
      else return bMy - aMy; // Show selected first
    });
  }

  async initializeTariffs(userSettings){
    this.myTariffIds = userSettings.data.tariffs.map(t=>t.id);  
    this.myTariffs = await this.repoTariff.where(this.myTariffIds);

    this.sidebar.optionsChanged();
  }

  async saveToStorageAndUpdateMyTariffs(){
    this.myTariffs = this.allTariffs.filter(t=>this.myTariffIds.includes(t.id));
    new UpdateUserSettings(this.depts).run({tariffs: this.getMyTariffReferences()})
    if(this.sidebar.settingsView) this.sidebar.settingsView.renderMapFilters();
  }

  getMyTariffs(){
    if(this.myTariffs.length==0) return this.getMyTariffReferences();
    return this.myTariffs;
  }

  getMyTariffReferences(){
    return this.myTariffIds.map(id=>{ return {id: id, type: "tariff" } })
  }

  isHighlighted(tariff) {
    const highlightedIds = this.theme.highlightedTariffs;
    return tariff.branding && (!highlightedIds || highlightedIds.includes(tariff.id));
  }
}