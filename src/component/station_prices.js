import ViewBase from './viewBase';
import StartTimeSelection from '../modal/startTimeSelection';
import {html, render} from 'lit-html';
import RepositoryStartTime from '../repository/settings/startTime';
import PriceListView from '../views/priceList';
import StationDetailsView from '../views/stationDetails';
import StationConnectors from './stationConnectors';
import GenericPopup from '../modal/genericPopup';
import { lastActivityOf } from '../helper/liveStatus';
import { BATTERY_TARGET, PARKING_TIME, parkingDuration, timeOfDayAfter, maxBatteryEnd } from '../helper/chargingMode';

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
    // Battery target (charge until the battery end level) or parking time (charge while parked)
    this.chargingMode = localStorage.getItem("chargingMode") == PARKING_TIME ? PARKING_TIME : BATTERY_TARGET;
    // parking_time_battery_limit of the selected charge point, caps the battery end level in parking time mode
    this.parkingTimeBatteryLimit = null;
    // Charging time of the selected charge point, the default parking time when switching to parking time mode
    this.lastChargePointDuration = null;
    // The charging mode needs a vehicle (battery range), otherwise only energy and duration are known
    this.hasVehicle = false;
    // "prices" or "connectors"
    this.activeTab = "prices";
    this.stationConnectors = new StationConnectors(sidebar, depts);
    this.initBatteryRangeSlider();
    this.renderBatteryRangeEditButton();
  }

  // ---------- Charging mode ----------

  getChargingMode(){
    return this.chargingMode;
  }

  isParkingTimeMode(){
    return this.chargingMode == PARKING_TIME && this.hasVehicle && !this.isTripBatteryRange;
  }

  // Switch "Set parking time": on = parking time mode, off = battery target mode
  chargingModeToggleTemplate(){
    if(!this.hasVehicle || this.isTripBatteryRange) return "";
    const parking = this.chargingMode == PARKING_TIME;

    return html`
      <label class="charging-mode-switch cp-clickable">
        <input type="checkbox" .checked="${parking}" @change="${(e)=>this.onChargingModeChanged(e.target.checked ? PARKING_TIME : BATTERY_TARGET)}">
        <span class="charging-mode-switch-track"></span>
        <span>${this.t("chargingModeSetParkingTime")}</span>
      </label>
    `;
  }

  onChargingModeChanged(mode){
    if(mode == this.chargingMode) return;

    if(mode == PARKING_TIME){
      // The start and the calculated end of the battery target mode are locked in,
      // the start doesn't move with the current time anymore
      const start = this.getStartTime();
      this.startTimeRepo.set(start);
      this.setParkingEndTime(timeOfDayAfter(start, this.lastChargePointDuration || 60));
    }
    else {
      // Back to now, the battery end level that was shown stays
      this.startTimeRepo.set(null);
      this.storeBatteryRange(this.getDisplayedBatteryRange());
      this.applyBatteryLimit(null);
    }

    this.chargingMode = mode;
    localStorage.setItem("chargingMode", mode);
    this.analytics.log('event', 'charging_mode_changed', { mode: mode });

    // Switching the mode opens the settings
    this.batteryRangeEditorOpen = true;
    this.renderBatteryRangeEditButton();
    if(this.startTimeChangedCallback) this.startTimeChangedCallback();
  }

  // Parking time mode: time of day (minutes since midnight) until the car is parked
  getParkingEndTime(){
    const stored = localStorage.getItem("parkingEndTime");
    if(stored != null) return parseInt(stored);
    return timeOfDayAfter(this.getStartTime(), 60);
  }

  setParkingEndTime(value){
    localStorage.setItem("parkingEndTime", value);
  }

  // Total parking time (charging + idle) in minutes
  getParkingDuration(){
    return parkingDuration(this.getStartTime(), this.getParkingEndTime());
  }

  selectParkingEndTime(){
    new StartTimeSelection(this.depts).show(this.getParkingEndTime(), (result)=>{
      this.setParkingEndTime(result);
      if(this.startTimeChangedCallback) this.startTimeChangedCallback();
      this.analytics.log('event', 'parking_end_time_changed', { new_value: result });
    }, { header: this.t("parkUntilSelectionHeader"), allowCurrentTime: false });
  }

  resetStartTime(){
    this.startTimeRepo.set(null);
    this.analytics.log('event', 'time_of_day_reset');
    if(this.startTimeChangedCallback) this.startTimeChangedCallback();
  }

  hasCustomStartTime(){
    return this.startTimeRepo.get() != null;
  }

  // Above the battery slider: the start and, in parking time mode, the parking end time
  chargingTimeControlsTemplate(){
    const parking = this.isParkingTimeMode();

    return html`
      <div class="charging-time-controls">
        <button class="charging-time-button pc-secondary" @click="${()=>this.selectStartTime()}">
          ${this.sf(this.t("chargingStartButton"), this.h().timeOfDay(this.getStartTime()))}
          <i class="fa fa-pencil charging-time-edit"></i>
        </button>
        ${parking ? html`
          <i class="fa fa-long-arrow-right"></i>
          <button class="charging-time-button pc-secondary" @click="${()=>this.selectParkingEndTime()}">
            ${this.sf(this.t("parkUntilButton"), this.h().timeOfDay(this.getParkingEndTime()))}
            <i class="fa fa-pencil charging-time-edit"></i>
          </button>
        ` : ""}
        ${!parking && this.hasCustomStartTime() ? html`
          <i class="fa fa-refresh cp-clickable charging-time-reset" title="${this.t("startTimeReset")}" @click="${()=>this.resetStartTime()}"></i>
        ` : ""}
      </div>
    `;
  }

  // e.g. "Battery start → end level (max. 60%)   20% → 60%", the levels are updated while dragging
  batteryLevelLabelTemplate(){
    const max = maxBatteryEnd(this.parkingTimeBatteryLimit);
    const text = this.isParkingTimeMode() && max < 100 ? this.sf(this.t("batteryLevelRangeMax"), max) : this.t("batteryLevelRange");
    const range = this.getDisplayedBatteryRange();
    return html`
      <div class="w3-small charging-battery-label">
        <span>${text}</span>
        <b class="charging-battery-values">${range[0]}% → ${range[1]}%</b>
      </div>
    `;
  }

  renderBatteryLevelLabel(){
    render(this.batteryLevelLabelTemplate(), this.getEl("batteryLevelLabel"));
  }

  renderChargingControls(){
    render(this.chargingModeToggleTemplate(), this.getEl("chargingModeToggle"));
    render(this.chargingTimeControlsTemplate(), this.getEl("chargingTimeControls"));
    this.renderBatteryLevelLabel();
  }

  // Parking time mode: the battery end level can't go beyond what's reachable within the parking time.
  // The range the user selected stays stored, only the shown end level is capped.
  applyBatteryLimit(limit){
    this.parkingTimeBatteryLimit = limit;
    const max = maxBatteryEnd(limit);
    const slider = this.batterySlider.noUiSlider;
    slider.updateOptions({ padding: [0, 100 - max] }, false);

    const range = this.getBatteryRange();
    slider.set([range[0], Math.min(range[1], max)], false);

    this.batterySlider.classList.toggle("battery-slider-limited", max < 100);
    this.batterySlider.style.setProperty("--battery-limit", `${max}%`);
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

    this.batterySlider.noUiSlider.on('end', (values, handle)=>{
      const shown = this.getDisplayedBatteryRange();
      // Moving only the start keeps the selected end level, even if a parking time limit caps the shown one
      const end = handle == 0 ? Math.max(this.getBatteryRange()[1], shown[0] + 1) : shown[1];
      this.storeBatteryRange([shown[0], end]);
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
    this.renderBatteryLevelLabel();
    if(this.isTripBatteryRange) return;
    const range = this.getDisplayedBatteryRange();
    this.getEl("chargeSummaryBatteryRange").innerText = `: ${range[0]}-${range[1]}%`;
  }

  // Selected battery range, sent to the API. In parking time mode the end level might be capped on the slider.
  getBatteryRange(){
    return this.getStoredOrDefaultBatteryRange();
  }

  // Battery range as shown on the slider
  getDisplayedBatteryRange(){
    return this.batterySlider.noUiSlider.get().map(v=>parseInt(v));
  }

  getStoredOrDefaultBatteryRange(){
    if(localStorage.getItem("batteryRange")){
      return JSON.parse(localStorage.getItem("batteryRange"));
    }
    else return this.defaultBatteryRange;
  }

  storeBatteryRange(range){
    localStorage.setItem("batteryRange",JSON.stringify(range));
  }

  onBatteryRangeChanged(callback){
    this.batteryChangedCallback = callback;
  }

  // The idle time line is only shown from a full minute on, below it would read "+0h 0min"
  parameterNoteTempl(obj){
    return html`
      <div class="charge-summary">
        ${this.chargingTimeSummaryTemplate(obj)}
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
        ${this.isParkingTimeMode() && obj.chargePointIdleDuration >= 1 ? html`
          <span class="charge-summary-item charge-summary-idle">
            ${this.sf(this.t("idleTimeSummary"), this.h().time(obj.chargePointIdleDuration), this.h().timeOfDay(this.getParkingEndTime()))}
          </span>
        ` : ""}
      </div>
    `;
  }

  // Both modes: e.g. "30min charging (18:00 → 18:30)". In parking time mode the idle time follows in an extra line.
  // In battery target mode a custom start time is highlighted, so it's clear that it's not now.
  chargingTimeSummaryTemplate(obj){
    const customStart = !this.isParkingTimeMode() && this.hasCustomStartTime() && !this.isTripBatteryRange;
    const start = html`<span class="${customStart ? "charge-summary-custom-time" : ""}">${this.h().timeOfDay(this.getStartTime())}</span>`;
    // The API returns fractions of minutes. Rounded like the parking end time, otherwise both could be 1 minute apart.
    const duration = Math.round(obj.chargePointDuration);
    const parts = [
      this.h().time(duration),
      start,
      this.h().timeOfDay(this.getEndTime(duration))
    ];
    // Placeholders of the translation, e.g. "{0} charging ({1} → {2})", replaced by text or markup
    const text = this.t("chargingTimeSummary").split(/\{(\d)\}/).map((piece, idx)=>idx % 2 == 1 ? parts[parseInt(piece)] : piece);

    return html`
      <span class="charge-summary-item">
        <i class="fa fa-clock-o"></i>
        ${text}
      </span>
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
      <button @click="${()=>this.onReportMissingPrice(context)}" class="w3-btn pc-secondary">
        ${this.t("fbReportMissingPriceHeader")}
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
    this.isTripBatteryRange = !!options.tripBatteryRange;
    this.hasVehicle = !!options.myVehicle;
    this.lastChargePointDuration = options.chargePointDuration;
    this.applyBatteryLimit(this.isParkingTimeMode() ? options.parkingTimeBatteryLimit : null);
    render(this.parameterNoteTempl(options),this.getEl("parameterNote"));
    // At a charging stop of a planned route this is the battery range of the stop
    const shownRange = options.tripBatteryRange || (options.batteryRange ? this.getDisplayedBatteryRange() : null);
    this.getEl("chargeSummaryBatteryRange").innerText = shownRange ? `: ${shownRange[0]}-${shownRange[1]}%` : "";
    this.renderBatteryRangeEditButton();
    this.renderChargingControls();

    const sortedPrices = prices.sort((a,b)=>this.sortPrice(a.price, b.price));
    new PriceListView(this.depts,this.sidebar).render(sortedPrices, options, station, "prices")
    render(this.stationPriceGeneralInfoTemplate(station, prices),this.getEl("priceInfo"))
    render(this.feedbackTemplate({options: options, station: station, prices: sortedPrices}),this.getEl("priceFeedback")); 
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