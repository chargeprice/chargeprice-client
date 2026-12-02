import { html, render } from 'lit-html';
import ViewBase from './viewBase';
import { WEEKDAYS, weekdayOf, utilizationAt, hasUsageData, elapsedSince } from '../helper/liveStatus';

// Keys are the values of charge_points.evses.status of the API, unknown values are shown as "unknown"
const STATUS_COLORS = {
  available: "evse-status-available",
  charging: "evse-status-charging",
  outoforder: "evse-status-out-of-order",
  inoperative: "evse-status-out-of-order"
};

const STATUS_LABELS = {
  available: "evseStatusAvailable",
  charging: "evseStatusCharging",
  reserved: "evseStatusReserved",
  blocked: "evseStatusBlocked",
  outoforder: "evseStatusOutOfOrder",
  inoperative: "evseStatusOutOfOrder",
  unknown: "evseStatusUnknown"
};

// Text for the time since the status changed, per status
const STATUS_TIME_LABELS = {
  available: "evseStatusLastUsed",
  charging: "evseStatusSince",
  blocked: "evseStatusSince"
};

const AXIS_HOURS = [0, 6, 12, 18, 23];

// Translation keys per weekday key of the API, e.g. "weekdayMonday" (and "weekdayMondayShort")
const WEEKDAY_LABELS = {
  mon: "weekdayMonday",
  tue: "weekdayTuesday",
  wed: "weekdayWednesday",
  thu: "weekdayThursday",
  fri: "weekdayFriday",
  sat: "weekdaySaturday",
  sun: "weekdaySunday"
};

// Fake utilization curve, shown blurred to free users (the real one isn't requested for them)
const PLACEHOLDER_UTILIZATION = [0.05, 0.03, 0.02, 0.02, 0.02, 0.03, 0.08, 0.15, 0.2, 0.25, 0.3, 0.45,
  0.55, 0.52, 0.5, 0.48, 0.55, 0.62, 0.6, 0.48, 0.3, 0.2, 0.12, 0.06];

// Content of the "Connectors" tab of a station: live status per EVSE and the typical utilization
export default class StationConnectors extends ViewBase {
  constructor(sidebar, depts) {
    super(depts);
    this.sidebar = sidebar;
    this.premiumGate = sidebar.premiumGate;
    this.analytics = depts.analytics();
    this.chargePoint = null;
    this.selectedWeekday = null;
    this.selectedHour = null;
  }

  // Called whenever the station or the selected charge point changes
  show(chargePoint){
    const changed = !this.chargePoint || this.chargePoint.id != chargePoint.id;
    this.chargePoint = chargePoint;
    if(changed || this.selectedWeekday == null) this.resetSelection();
    this.render();
  }

  resetSelection(){
    const now = new Date();
    this.selectedWeekday = weekdayOf(now);
    this.selectedHour = now.getHours();
  }

  template(){
    const cp = this.chargePoint;
    if(!cp) return "";
    const restricted = this.premiumGate.isRestricted();

    return html`
      <div class="w3-container">
        ${this.evseListTemplate(cp, restricted)}
        ${restricted ? this.upsellButtonTemplate() : ""}
        <hr class="connectors-divider">
        <h4 class="utilization-header">${this.t("utilizationHeader")}</h4>
        ${restricted ? this.lockedChartTemplate() : this.utilizationTemplate(cp.usage)}
      </div>
    `;
  }

  evseListTemplate(cp, restricted){
    if(cp.evses.length == 0) return html`<p class="w3-small w3-text-gray">${this.t("evseListEmpty")}</p>`;

    return html`
      <div class="evse-list">
        ${cp.evses.map(evse=>html`
          <div class="evse-row">
            <span class="evse-id">${evse.id}</span>
            ${this.evseStatusTemplate(evse, restricted)}
          </div>
        `)}
      </div>
    `;
  }

  // The status per EVSE (incl. the time since the last status change) is premium, free users only see the EVSE IDs
  evseStatusTemplate(evse, restricted){
    if(restricted || !evse.status) return "";
    const label = this.t(STATUS_LABELS[evse.status] || STATUS_LABELS.unknown);
    const time = this.evseStatusTimeText(evse);

    return html`
      <span class="evse-status">
        <span class="${STATUS_COLORS[evse.status] || "w3-text-gray"}">${label}</span>
        ${time ? html`<span class="evse-status-time">${time}</span>` : ""}
      </span>
    `;
  }

  // Available: when it was used the last time, e.g. "(last used: 25 min ago)".
  // Charging or blocked: how long it's been occupied, e.g. "(since: 45 min)". Other statuses: no time.
  evseStatusTimeText(evse){
    if(!evse.statusSince) return null;
    const key = STATUS_TIME_LABELS[evse.status];
    return key ? this.sf(this.t(key), this.duration(evse.statusSince)) : null;
  }

  upsellButtonTemplate(){
    const text = this.premiumGate.isEmcPaywall()
      // EMC is German only
      ? "Nutzung pro Ladepunkt und Auslastung mit deiner EMC Mitgliedschaft"
      : this.t("connectorsUpsellButton");

    return html`
      <button class="w3-btn pc-main connectors-upsell-btn" @click="${()=>this.premiumGate.showPremiumScreen("connectors_tab")}">
        <i class="fa fa-star"></i> <span>${text}</span>
      </button>
    `;
  }

  utilizationTemplate(usage){
    if(!hasUsageData(usage)) return html`<p class="w3-small w3-text-gray">${this.t("utilizationNoData")}</p>`;

    const values = (usage[this.selectedWeekday] || {}).utilization || [];
    const today = weekdayOf(new Date());
    const isToday = this.selectedWeekday == today;
    const selectedValue = utilizationAt(usage, this.selectedWeekday, this.selectedHour);

    return html`
      <div class="w3-small w3-text-gray">
        ${this.t(this.weekdayKey(this.selectedWeekday))}${isToday ? html` · ${this.t("utilizationToday")}` : ""}
      </div>
      <div class="utilization-days" role="group" aria-label="${this.t("utilizationHeader")}">
        ${WEEKDAYS.map(day=>html`
          <button class="utilization-day ${day == this.selectedWeekday ? "pc-main" : ""}"
            aria-pressed="${day == this.selectedWeekday}"
            @click="${()=>this.onWeekdaySelected(day)}">${this.t(this.weekdayKey(day) + "Short")}</button>
        `)}
      </div>
      <div class="utilization-readout" aria-live="polite">
        <span class="utilization-readout-hour">${this.hourLabel(this.selectedHour)}</span>
        <span>${selectedValue == null ? this.t("utilizationNoDataHour") : this.sf(this.t("utilizationInUse"), this.h().perc(selectedValue))}</span>
      </div>
      ${this.chartTemplate(values, isToday ? new Date().getHours() : null)}
      <div class="w3-small w3-text-gray utilization-footnote">${this.t("utilizationFootnote")}</div>
    `;
  }

  // Single series bar chart, one bar per hour. Hovering (or tapping) a bar shows its value in the readout above.
  chartTemplate(values, currentHour, interactive = true){
    const hours = [...Array(24).keys()];
    return html`
      <div class="utilization-chart" @mouseleave="${()=>interactive && this.onHourSelected(currentHour != null ? currentHour : this.selectedHour)}">
        <div class="utilization-bars">
          ${hours.map(hour=>{
            const value = values[hour];
            const hasValue = typeof value === "number";
            const classes = [
              "utilization-bar",
              hasValue ? "" : "utilization-bar-empty",
              hour == currentHour ? "utilization-bar-now" : "",
              interactive && hour == this.selectedHour ? "utilization-bar-selected" : ""
            ].join(" ");
            return html`
              <div class="utilization-bar-slot"
                title="${interactive ? `${this.hourLabel(hour)}: ${hasValue ? this.h().perc(value) : this.t("utilizationNoDataHour")}` : ""}"
                @mouseenter="${()=>interactive && this.onHourSelected(hour)}"
                @click="${()=>interactive && this.onHourSelected(hour)}">
                <div class="${classes}" style="height: ${hasValue ? Math.max(value * 100, 2) : 2}%"></div>
              </div>
            `;
          })}
        </div>
        <div class="utilization-axis">
          ${AXIS_HOURS.map(hour=>html`<span>${String(hour).padStart(2, "0")}</span>`)}
        </div>
      </div>
    `;
  }

  lockedChartTemplate(){
    return html`
      <div class="utilization-locked cp-clickable" @click="${()=>this.premiumGate.showPremiumScreen("connectors_tab_chart")}">
        <div aria-hidden="true">${this.chartTemplate(PLACEHOLDER_UTILIZATION, null, false)}</div>
      </div>
      <div class="w3-small w3-text-gray utilization-footnote">${this.t("utilizationFootnote")}</div>
    `;
  }

  // e.g. "45 min", "32 h", "2 weeks"
  duration(date){
    const elapsed = elapsedSince(date);
    const unit = elapsed.unit.charAt(0).toUpperCase() + elapsed.unit.slice(1);
    const plural = elapsed.value == 1 ? "" : "s";
    return this.sf(this.t(`duration${unit}${plural}`), elapsed.value);
  }

  hourLabel(hour){
    return `${String(hour).padStart(2, "0")}:00`;
  }

  weekdayKey(day){
    return WEEKDAY_LABELS[day];
  }

  onWeekdaySelected(day){
    this.selectedWeekday = day;
    this.analytics.log('event', 'utilization_weekday_selected', { weekday: day });
    this.render();
  }

  onHourSelected(hour){
    if(hour == null || hour == this.selectedHour) return;
    this.selectedHour = hour;
    this.render();
  }


  render(){
    render(this.template(), this.getEl("connectorsTabContent"));
  }
}
