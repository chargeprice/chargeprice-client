import ViewBase from './viewBase';
import StartTimeSelection from '../modal/startTimeSelection';
import {html, render} from 'lit-html';
import RepositoryStartTime from '../repository/settings/startTime';
import PriceListView from '../views/priceList';
import StationDetailsView from '../views/stationDetails';
import StationConnectors from './stationConnectors';
import GenericPopup from '../modal/genericPopup';
import { lastActivityOf } from '../helper/liveStatus';

export default class StationPrices extends ViewBase{
  constructor(sidebar,depts) {
    super(depts);
    this.sidebar = sidebar;
    this.analytics = depts.analytics();
    this.startTimeRepo = new RepositoryStartTime();
    this.currentChargePoint = null;
    this.chargePointsSortedByPower = []
    this.settingsPrimitive = depts.settingsPrimitive();
    this.chargingStationRepo = depts.chargingStation();
    this.customConfig = depts.customConfig();
    this.defaultBatteryRange = [20,80];
    this.batteryRangeEditorOpen = false;
    // At a charging stop of a planned route the battery range comes from the route, it can't be edited here
    this.isTripBatteryRange = false;
    // "prices" or "connectors"
    this.activeTab = "prices";
    this.stationConnectors = new StationConnectors(sidebar, depts);
    this.initBatteryRangeSlider();
    this.renderBatteryRangeEditButton();
  }

  batteryRangeEditButtonTemplate(){
    if(this.isTripBatteryRange) return "";

    return html`
      <span class="charge-summary-edit cp-clickable" @click="${()=>this.onToggleBatteryRangeEditor()}">
        <i class="fa fa-${this.batteryRangeEditorOpen ? "chevron-up" : "pencil"}"></i> ${this.t("myChargeEdit")}
      </span>
    `;
  }

  renderBatteryRangeEditButton(){
    render(this.batteryRangeEditButtonTemplate(),this.getEl("batteryRangeEditButton"));
    this.getEl("batteryRangeEditor").style.display = this.batteryRangeEditorOpen && !this.isTripBatteryRange ? "block" : "none";
  }

  onToggleBatteryRangeEditor(){
    this.batteryRangeEditorOpen = !this.batteryRangeEditorOpen;
    if(this.batteryRangeEditorOpen) this.analytics.log('event', 'battery_editor_opened');
    this.renderBatteryRangeEditButton();
  }

  initBatteryRangeSlider(){
    this.batterySlider = this.getEl("batteryRange");

    noUiSlider.create(this.batterySlider, {
      start: this.getStoredOrDefaultBatteryRange(),
      step: 1,
      margin: 1,
      connect: true,
      range: { min: 0,max: 100 }
    });

    this.batterySlider.noUiSlider.on('update', ()=>this.renderBatteryRangeValues());

    this.batterySlider.noUiSlider.on('end', ()=>{
      this.storeBatteryRange();
      const range = this.getBatteryRange();

      this.analytics.log('event', 'battery_changed',{
        percentage_start: range[0],
        percentage_end: range[1]
      });

      if(this.batteryChangedCallback) this.batteryChangedCallback();
    });
  }

  // Shown in the header, e.g. "My charge: 20-80%", updated live while dragging
  renderBatteryRangeValues(){
    if(this.isTripBatteryRange) return;
    const range = this.getBatteryRange();
    this.getEl("chargeSummaryBatteryRange").innerText = `: ${range[0]}-${range[1]}%`;
  }

  getBatteryRange(){
    return this.batterySlider.noUiSlider.get().map(v=>parseInt(v));
  }

  getStoredOrDefaultBatteryRange(){
    if(localStorage.getItem("batteryRange")){
      return JSON.parse(localStorage.getItem("batteryRange"));
    }
    else return this.defaultBatteryRange;
  }

  storeBatteryRange(){
    localStorage.setItem("batteryRange",JSON.stringify(this.getBatteryRange()));
  }

  onBatteryRangeChanged(callback){
    this.batteryChangedCallback = callback;
  }

  parameterNoteTempl(obj){
    return html`
      <div class="charge-summary">
        <span class="charge-summary-item">
          <i class="fa fa-clock-o"></i>
          <span class="link-text" @click="${()=>this.selectStartTime()}">${this.h().timeOfDay(this.getStartTime())}</span>
          &rarr;
          ${this.h().timeOfDay(this.getEndTime(obj.chargePointDuration))}
          <span class="w3-text-gray">(${this.h().time(obj.chargePointDuration)})</span>
        </span>
        <span class="charge-summary-item">
          <i class="fa fa-bolt"></i>
          ${this.h().int(obj.chargePointEnergy)} kWh
          <span class="w3-text-gray">(ø ${this.h().power(obj.chargePointEnergy*60/obj.chargePointDuration)} kW)</span>
        </span>
        ${obj.tripBatteryRange ? html`
          <span class="charge-summary-item charge-summary-trip">
            <i class="fa fa-route"></i>
            ${this.sf(this.t("routeChargeStopBatteryRange"), obj.tripBatteryRange[0], obj.tripBatteryRange[1])}
          </span>
        ` : ""}
      </div>
    `;
  }

  currentChargePointTemplate(){
    const obj = this.currentChargePoint;
    if(!obj)return "";
    return this.chargePointsSortedByPower.map(cp=> html`
      <span @click="${()=>this.onChargePointChanged(cp)}" class="cp-button ${cp == obj ? "pc-main" : "w3-light-gray"} ${cp.supportedByVehicle ? "": "w3-disabled"}">
        <label>${cp.power} kW</label> <label class="w3-small">${this.h().upper(cp.plug)}</label>
        <label class="w3-small">${this.availabilityCountTemplate(cp) }</label>
        ${this.customConfig.isInternalMode() ? this.evseIdsTemplate(cp) : ""}
      </span>
    `);
  }

  evseIdsTemplate(chargePoint){
    const evseIds = chargePoint.evseIds || [];
    if(evseIds.length == 0) return "";

    return html`${evseIds.map(id=>html`<label class="w3-tiny w3-block">${id}</label>`)}`;
  }

  availabilityCountTemplate(chargePoint){
    if(chargePoint.availableCount == null) return `${chargePoint.count}x`;

    const countText = `${chargePoint.availableCount}\/${chargePoint.count}`;
    // With the inactivity warning the available count can't be trusted
    const color = chargePoint.inactivityWarning ? "w3-light-gray" : (chargePoint.availableCount == 0 ? "w3-red" : "w3-green");
    
    return html`<span class="w3-tag ${color}">${countText} ${this.t("liveStatusAvailable")}</span>`;
  }

  tabsTemplate(){
    const tab = (id, icon, label)=>html`
      <button role="tab" class="station-tab ${this.activeTab == id ? "station-tab-active" : ""}"
        aria-selected="${this.activeTab == id}" @click="${()=>this.selectTab(id)}">
        <i class="fa fa-${icon}"></i> ${label}
      </button>
    `;
    return html`
      <div class="station-tabs" role="tablist">
        ${tab("prices", "tag", this.t("stationTabPrices"))}
        ${tab("connectors", "plug", this.t("stationTabConnectors"))}
      </div>
    `;
  }

  selectTab(tab){
    if(this.activeTab == tab) return;
    this.activeTab = tab;
    this.analytics.log('event', 'station_tab_selected', { tab: tab });
    this.renderTabs();
  }

  renderTabs(){
    render(this.tabsTemplate(), this.getEl("stationTabs"));
    this.toggle("pricesTabContent", this.activeTab == "prices");
    this.toggle("connectorsTabContent", this.activeTab == "connectors");
  }

  // Below the charge points: inactivity warning (everyone), otherwise the last activity (premium)
  chargePointStatusTemplate(){
    const cp = this.currentChargePoint;
    if(!cp) return "";
    const isPremiumFeature = !this.sidebar.premiumGate.isRestricted();
    const lastActivity = lastActivityOf(cp);

    if(cp.inactivityWarning){
      return html`
        <div class="cp-status-row">
          <span class="inactivity-warning cp-clickable" @click="${()=>this.onInactivityWarningInfo()}">
            <i class="fa fa-exclamation-triangle"></i>
            ${lastActivity ? this.sf(this.t("inactivityWarning"), this.stationConnectors.duration(lastActivity)) : this.t("inactivityWarningUnknown")}
            <i class="fa fa-info-circle"></i>
          </span>
        </div>
      `;
    }

    if(!isPremiumFeature || !lastActivity) return "";

    return html`
      <div class="cp-status-row">${this.sf(this.t("lastActivity"), this.stationConnectors.duration(lastActivity))}</div>
    `;
  }

  renderChargePointStatus(){
    render(this.chargePointStatusTemplate(), this.getEl("chargePointStatus"));
  }

  onInactivityWarningInfo(){
    new GenericPopup(this.depts).show({ header: this.t("inactivityWarningInfoHeader"), message: this.t("inactivityWarningInfo") });
  }

  // Only premium users can report missing prices
  feedbackTemplate(context){
    if(this.sidebar.premiumGate.isRestricted()) return "";

    return html`
      <button @click="${()=>this.onReportMissingPrice(context)}" class="w3-btn report-wrong-price-btn">
        <i class="fa fa-flag"></i> ${this.t("fbReportMissingPriceHeader")}
      </button>
    `;
  }

  stationPriceGeneralInfoTemplate(station, prices){
    if(!station.isFreeCharging && prices.length == 0){
      return html`<label class="w3-tag w3-light-blue-grey w3-margin-top"><i class="fa fa-info"></i> ${this.t("noTariffAvailable")}</label>`;
    }
    else if(station.isFreeCharging && prices.length > 0 && prices.some(p=>p.price > 0)) {
      return html`<label class="w3-tag w3-pale-red w3-margin-top"><i class="fa fa-exclamation"></i> ${this.t("freeStationWithPricesInfo")}</label>`;
    }
    else return "";
  }

  showStation(station, options, loadAvailability=true){
    // A new station starts on the prices tab, the reload with the live status keeps the tab
    if(!this.currentStation || this.currentStation.id != station.id) this.activeTab = "prices";
    const previousChargePoint = this.currentChargePoint;
    this.chargePointsSortedByPower = this.sortChargePointsByPower(station.chargePoints);
    // Keep the selected charge point when the station is reloaded with the live status
    this.currentChargePoint = (loadAvailability || !previousChargePoint) ? this.chargePointsSortedByPower[0] :
      (this.chargePointsSortedByPower.find(cp=>cp.power == previousChargePoint.power && cp.plug == previousChargePoint.plug) || this.chargePointsSortedByPower[0]);
    this.renderCurrentChargePointTemplate();
    this.renderTabs();
    this.renderChargePointStatus();
    this.stationConnectors.show(this.currentChargePoint);
    this.selectedChargePointChangedCallback();
    this.renderStationDetails(station);

    if(loadAvailability) this.loadStationWithAvailability(station, options);
  }

  // Premium: live status of all sources (incl. paid external ones). Free: only the open data live status.
  // The typical utilization is only requested where it's shown (premium).
  loadStationWithAvailability(station,options){
    const premiumGate = this.sidebar.premiumGate;
    this.chargingStationRepo.getStationDetails(station.id,{
      availability: premiumGate.isPremium() ? "true" : "limited",
      usage: !premiumGate.isRestricted(),
      myVehicle: options.myVehicle
    }).then(data=>{
      // Another station was opened in the meantime
      if(!this.currentStation || this.currentStation.id != data.id) return;
      this.showStation(data, options, false);
    });
  }

  renderCurrentChargePointTemplate(){
    render(this.currentChargePointTemplate(),document.getElementById("select-charge-point"));
  }

  onChargePointChanged(value){
    if(!value.supportedByVehicle) return;
    this.currentChargePoint = value;
    this.renderCurrentChargePointTemplate();
    this.renderChargePointStatus();
    this.stationConnectors.show(value);
    if(this.selectedChargePointChangedCallback) this.selectedChargePointChangedCallback(value);
  }
 
  updateStationPrice(station,prices,options){
    render(this.parameterNoteTempl(options),this.getEl("parameterNote"));
    // At a charging stop of a planned route this is the battery range of the stop
    this.getEl("chargeSummaryBatteryRange").innerText = options.batteryRange ? `: ${options.batteryRange[0]}-${options.batteryRange[1]}%` : "";
    this.isTripBatteryRange = !!options.tripBatteryRange;
    this.renderBatteryRangeEditButton();

    const sortedPrices = prices.sort((a,b)=>this.sortPrice(a.price, b.price));
    new PriceListView(this.depts,this.sidebar).render(sortedPrices, options, station, "prices")
    render(this.stationPriceGeneralInfoTemplate(station, prices),this.getEl("priceInfo"))
    render(this.feedbackTemplate({options: options, station: station, prices: sortedPrices}),this.getEl("priceFeedback")); 
  }

  // No plug for the selected EV: no prices of a previous station may stay visible
  showIncompatible(){
    ["prices", "parameterNote", "priceFeedback"].forEach(id=>render("", this.getEl(id)));
    render(html`<label class="w3-tag w3-light-blue-grey w3-margin-top"><i class="fa fa-info"></i> ${this.t("evIncompatible")}</label>`, this.getEl("priceInfo"));
  }

  renderStationDetails(station){
    this.currentStation = station;
    const tripAction = this.sidebar.routePlanner ? this.sidebar.routePlanner.chargeStopActionTemplate(station) : "";
    new StationDetailsView(this.depts).render(station,"station-info", tripAction);
  }

  // e.g. after the station became a charging stop of the route
  refreshStationDetails(){
    if(this.currentStation) this.renderStationDetails(this.currentStation);
  }

  sortChargePointsByPower(chargePoints) {
    return chargePoints.sort((a,b)=>{
      const b1 = b.supportedByVehicle;
      const a1 = a.supportedByVehicle;

      if(b1 == a1) return (b.power-a.power);
      else return b1 - a1;
    });
  }

  sortPrice(a,b){
    if(a!=null && b!=null) return a - b;
    if(a==null && b!=null) return 1;
    if(b==null && a!=null) return -1;
    return 0;
  }

  onStartTimeChanged(callback){
    this.startTimeChangedCallback = callback;
  }

  onSelectedChargePointChanged(callback){
    this.selectedChargePointChangedCallback=callback;
  }

  onReportMissingPrice(context){
    this.sidebar.feedback.missingPrice(context.station, this.currentChargePoint);
  }

  getStartTime(){
    const storedStartTime = this.startTimeRepo.get();
    if(storedStartTime != null) return storedStartTime;
    const time = new Date();
    return time.getHours()*60+time.getMinutes();
  }

  getEndTime(duration){
    return (this.getStartTime() + duration) % 1440;
  }

  getCurrentChargePoint(){
    return this.currentChargePoint;
  }

  selectStartTime(){
    new StartTimeSelection(this.depts).show(this.startTimeRepo.get(), (result)=>{
      this.startTimeRepo.set(result);
      if(this.startTimeChangedCallback) this.startTimeChangedCallback();
      
      this.analytics.log('event', 'time_of_day_changed',{new_value: result});
    })
  }

}