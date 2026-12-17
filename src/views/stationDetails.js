import { html, render } from 'lit-html';
var dayjs = require('dayjs');
import ViewBase from '../component/viewBase';
import GenericPopup from '../modal/genericPopup';
import FACILITIES from '../helper/facilities';
import { isExpertMode } from '../helper/expertMode';
import { isFavorite, toggleFavorite, poiEntry } from '../helper/favorites';
export default class StationDetailsView extends ViewBase {
  constructor(depts) {
    super(depts);
    this.depts = depts;
    this.analytics = depts.analytics();
    this.customConfig = depts.customConfig();
  }

  // extra: optional template shown on top, e.g. the "use as charging stop" button of the route planner
  template(station, extra){
    const url = `${this.customConfig.isIOS() ? 'maps' : 'https' }://maps.google.com/maps?daddr=${station.latitude},${station.longitude}&ll=`;
    return html`
      ${extra || ""}
      ${this.heroTemplate(station)}
      <label class="w3-margin-top">${station.address}</label><br>

      <div class="cp-margin-top-small">
        ${station.network  ? html`
          <span class="w3-tag w3-light-gray cp-margin-top-small">
            <label><i class="fa fa-sitemap"></i> ${station.network}</label>
          </span>
        `:""}
        ${station.faultReported ? html`<span class="w3-tag w3-link w3-red cp-margin-top-small" @click="${()=>this.onFaultReport(station)}">
          <i class="fa fa-exclamation"></i> ${this.t("faultReported")}</span>`:""}
        ${station.isFreeParking ? html`<span class="w3-tag w3-green cp-margin-top-small ${station.priceDescription ? "w3-link" : ""}" @click="${()=>this.onFreeCharging(station)}">${this.t("freeParking")}</span>`:""}
        ${station.isFreeCharging  ? html`<span class="w3-tag w3-green cp-margin-top-small ${station.priceDescription ? "w3-link" : ""}" @click="${()=>this.onFreeCharging(station)}">${this.t("freeCharging")}</span>`:""}
        ${station.parkingDescription  ? html`
        <span class="w3-tag w3-light-gray cp-margin-top-small w3-link" @click="${()=>this.onParkingFees(station)}">
          <i class="fa fa-parking"></i> ${this.t("parkingFees")}
        </span>
        `:""}

        <span class="w3-tag w3-light-gray cp-margin-top-small">
          <a href="${url}" @click="${()=>this.onOpenInMaps()}" target="_blank"><i class="fa fa-location-arrow"></i> ${this.t("openInMapsLink")}</a>
        </span>

        ${station.sourceLabel ? html`<span class="w3-text-gray w3-block w3-tiny">
          ${this.t("poiDataSourceTitle")} ${station.sourceLabel}
        </span>` : ""}

        ${this.facilitiesTemplate(station)}
        ${this.poiInfoTemplate(station)}

        ${isExpertMode() ? this.expertTemplate(station) : ""}
        ${this.customConfig.isInternalMode() ? this.internalTemplate(station) : ""}
      </div>
    `;
  }

  // Photo area (placeholder: the API has no photos yet), live status and favorite button
  heroTemplate(station){
    const favorite = isFavorite("pois", station.id);
    const status = this.stationStatus(station);
    const streetView = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${station.latitude},${station.longitude}`;
    return html`
      <div class="poi-hero">
        <i class="fa fa-charging-station poi-hero-icon" aria-hidden="true"></i>
        <span class="poi-hero-note"><i class="fa fa-camera"></i> ${this.t("poiPhotoSoon")}</span>
        <a class="poi-hero-link" href="${streetView}" target="_blank" rel="noopener noreferrer"><i class="fa fa-street-view"></i> Street View</a>
        <span class="poi-status ${status.level}"><i class="fa fa-circle"></i> ${status.text}</span>
        <button type="button" class="fav-heart poi-fav ${favorite ? "active" : ""}" aria-pressed="${favorite}"
          title="${this.t(favorite ? "favRemove" : "favAdd")}" aria-label="${this.t(favorite ? "favRemove" : "favAdd")}"
          @click="${()=>this.onToggleFavorite(station)}"><i class="fa fa-heart"></i></button>
      </div>
    `;
  }

  // Real data: free charging points, only known with Premium and for connected stations
  stationStatus(station){
    const known = (station.chargePoints || []).filter(cp=>cp.availableCount != null);
    if(known.length == 0) return { level: "unknown", text: this.t("poiStatusUnknown") };
    const free = known.reduce((sum, cp)=>sum + cp.availableCount, 0);
    const total = known.reduce((sum, cp)=>sum + cp.count, 0);
    if(free == 0) return { level: "busy", text: this.t("poiStatusBusy") };
    return { level: "free", text: this.sf(this.t("poiStatusFree"), free, total) };
  }

  onToggleFavorite(station){
    toggleFavorite("pois", poiEntry(station));
    if(this.root) this.render(station, this.root, this.extra);
  }

  // Key facts (real), then opening hours and utilization (examples, labelled as preview)
  poiInfoTemplate(station){
    const count = (station.chargePoints || []).reduce((sum, cp)=>sum + (cp.count || 0), 0);
    const parkingKey = { parking_lot: "poiParkingLot", parking_garage: "poiParkingGarage", underground_parking_garage: "poiParkingUnderground", on_street: "poiParkingStreet", on_driveway: "poiParkingDriveway", along_motorway: "poiParkingMotorway" }[station.parkingType];
    const facts = [
      ["fa-plug", this.t("poiPoints"), count],
      ["fa-parking", this.t("poiParking"), parkingKey ? this.t(parkingKey) : null],
      ["fa-rotate", this.t("poiUpdated"), station.updatedAt ? dayjs(station.updatedAt).format("DD.MM.YYYY") : null]
    ].filter(f=>f[2]);
    return html`
      <div class="poi-facts">
        ${facts.map(([icon, label, value])=>html`<div class="poi-fact"><i class="fa ${icon}"></i><span><small>${label}</small>${value}</span></div>`)}
      </div>
      <details class="poi-more">
        <summary><i class="fa fa-chart-column"></i> ${this.t("poiMore")} <span class="account-mock-chip">${this.t("accountMockBadge")}</span></summary>
        <div class="poi-more-title"><i class="fa fa-clock"></i> ${this.t("poiHours")}</div>
        <div class="poi-hours"><span>${this.t("poiEveryDay")}</span><strong>00:00 – 24:00</strong></div>
        <div class="poi-more-title"><i class="fa fa-chart-column"></i> ${this.t("poiUtilization")}</div>
        ${this.utilizationTemplate()}
      </details>
    `;
  }

  // Example values, the same for every station: the API has no utilization data yet
  utilizationTemplate(){
    const values = [8, 6, 5, 5, 6, 10, 22, 38, 46, 42, 40, 48, 57, 52, 45, 47, 58, 74, 81, 66, 47, 32, 20, 12];
    const now = new Date().getHours();
    return html`
      <div class="poi-chart" role="img" aria-label="${this.t("poiUtilization")}">
        ${values.map((v, hour)=>html`<span class="poi-bar ${hour == now ? "now" : ""}" style="height:${v}%" title="${hour}:00 · ${v} %"></span>`)}
      </div>
      <div class="poi-chart-axis"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>24h</span></div>
    `;
  }

  facilitiesTemplate(station){
    const facilities = station.facilities || [];
    if(facilities.length == 0) return "";

    return html`
      <div class="w3-block">
        ${FACILITIES.filter(f=>facilities.includes(f.id)).map(f=>html`
          <span class="w3-tag w3-white w3-border cp-margin-top-small">
            <label><i class="fa fa-${f.icon}"></i> ${this.t('facility_'+f.id)}</label>
          </span>
        `)}
      </div>
    `;
  }

  // Extra technical details, shown when "Expert mode" is on in the user profile
  expertTemplate(station){
    const row = (label, value, copy) => value == null || value === "" ? "" : html`
      <tr>
        <th>${label}</th>
        <td><code>${value}</code>${copy ? html` <button type="button" class="expert-copy" title="${this.t("expertCopy")}" aria-label="${this.t("expertCopy")}" @click="${()=>this.copyText(String(value))}"><i class="fa fa-copy"></i></button>` : ""}</td>
      </tr>`;
    const coords = station.latitude != null ? `${Number(station.latitude).toFixed(6)}, ${Number(station.longitude).toFixed(6)}` : null;
    const chargePoints = station.chargePoints || [];

    return html`
      <details class="expert-details" open>
        <summary><i class="fa fa-flask"></i> ${this.t("expertDetailsHeader")}</summary>
        <table class="expert-table">
          ${row(this.t("expertStationId"), station.id, true)}
          ${row(this.t("expertDataSource"), [station.dataAdapter, station.sourceLabel].filter(Boolean).join(" / "))}
          ${row(this.t("expertOperatorId"), station.networkId, true)}
          ${row(this.t("expertCountry"), station.country)}
          ${row(this.t("expertCoordinates"), coords, true)}
        </table>
        ${chargePoints.length ? html`
          <div class="expert-subtitle">${this.t("expertChargePoints")} (${chargePoints.length})</div>
          <table class="expert-table">
            ${chargePoints.map(cp=>html`
              <tr>
                <th>${cp.power} kW</th>
                <td>${cp.plug || ""}${cp.count ? ` × ${cp.count}` : ""}${cp.supportedByVehicle === false ? html` <i class="fa fa-ban expert-muted" aria-hidden="true"></i>` : ""}</td>
              </tr>
            `)}
          </table>
        ` : ""}
      </details>
    `;
  }

  copyText(text){
    if(navigator.clipboard) navigator.clipboard.writeText(text).catch(()=>{});
  }

  internalTemplate(station){
    return html`
      <table id="monitoringTable" class="google-sheets-table">
        <tr>
          <td>${station.network}</td>
          <td>${station.id}</td>
          <td>${station.dataAdapter}</td>
          <td>${station.latitude}</td>
          <td>${station.longitude}</td>
          <td>${station.chargePoints.map(cp=>cp.power).filter((v, i, a) => a.indexOf(v) === i).join(", ")} kW</td>
        </tr>
      </table>
      <table id="poiTable" class="google-sheets-table">
        <tr>
          <td>${station.name}</td>
          <td></td>
          <td>${station.address}</td>
          <td>${station.latitude}</td>
          <td>${station.longitude}</td>
        </tr>
      </table>
      <button @click="${()=>this.copyTableToClipboard("monitoringTable")}">Copy monitoring</button>
      <button @click="${()=>this.copyTableToClipboard("poiTable")}">Copy POI</button>
    `;
  }

  render(station,root,extra){
    this.root = root;
    this.extra = extra;
    render(this.template(station, extra),document.getElementById(root));
  }

  onFaultReport(station){
    const report = station.faultReport;
    const message = `${report.description} (${dayjs(new Date(report.created*1000)).format("DD.MM.YYYY")})`;
    new GenericPopup(this.depts).show({header: this.t("faultReported"), message: message});
  }

  onParkingFees(station){
    new GenericPopup(this.depts).show({header: this.t("parkingFees"), message: this.h().multiLine(station.parkingDescription)});
  }

  onFreeCharging(station){
    if(!station.priceDescription) return;
    new GenericPopup(this.depts).show({header: this.t("freeCharging"), message: station.priceDescription});
  }

  onOpenInMaps(){
    this.analytics.log('event', 'open_in_maps_clicked');
  }

  copyTableToClipboard(elementId){
    let el = this.getEl(elementId);
    let body = document.body, range, sel;
    if (document.createRange && window.getSelection) {
        range = document.createRange();
        sel = window.getSelection();
        sel.removeAllRanges();
        try {
            range.selectNodeContents(el);
            sel.addRange(range);
        } catch (e) {
            range.selectNode(el);
            sel.addRange(range);
        }
        document.execCommand("copy");

    } else if (body.createTextRange) {
        range = body.createTextRange();
        range.moveToElementText(el);
        range.select();
        range.execCommand("Copy");
    }
}
}

