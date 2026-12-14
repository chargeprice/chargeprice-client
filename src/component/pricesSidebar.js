import { html, render } from 'lit-html';
import ViewBase from './viewBase';
export default class PricesSidebar extends ViewBase {
  constructor(depts) {
    super(depts);
    this.analytics = depts.analytics();
    this.themeLoader = depts.themeLoader();
  }

  template(){
    return html`
      <div class="w3-container w3-margin-top">
        <div id="station-info"></div>
      </div>
      <div id="stationTabs"></div>
      <div class="w3-container">
        <div id="select-charge-point"></div>
        <!-- Inactivity warning and last activity of the selected charge point -->
        <div id="chargePointStatus"></div>
      </div>
      <div id="connectorsTabContent" style="display: none;"></div>
      <div id="pricesTabContent">
      <div class="charge-summary-box">
        <div class="charge-summary-header-row">
          <label class="charge-summary-header">${this.t("myChargeHeader")}<span id="chargeSummaryBatteryRange"></span></label>
          <span id="batteryRangeEditButton"></span>
        </div>
        <!-- Switch "Set parking time" -->
        <div id="chargingModeToggle"></div>
        <div id="parameterNote" class="w3-medium"></div>
        <!-- Static, the slider is created once and only shown/hidden -->
        <div id="batteryRangeEditor" class="charge-summary-editor" style="display: none;">
          <!-- Start time and, in parking time mode, the parking end time -->
          <div id="chargingTimeControls"></div>
          <div id="batteryLevelLabel"></div>
          <div id="batteryRange"></div>
          <div class="w3-small charge-summary-editor-info">${this.t("batteryRangeSimulationInfo")}</div>
        </div>
      </div>

      <div id="priceInfo" class="w3-container"></div>

      <div id="prices" class="no-user-select"></div> 
      <div id="priceFeedback" class="w3-margin-top w3-container w3-margin-bottom"></div>
      </div>
      
      ${this.themeLoader.isDefaultTheme() ? html`
        <div @click="${()=>this.openProLink()}" class="w3-margin-top w3-container pc-main cp-clickable w3-padding" style="padding-bottom: 12px !important">
          <i class="fa fa-plus-circle "></i> <span>${this.t("infoProHeader")}</span>
          <span class="w3-small w3-block">${this.t("infoProSub")}</span>
        </div>
      `:""}
    `;
  }

  render(){
    render(this.template(),document.getElementById("pricesContent"));
  }

  openProLink(){
    this.analytics.log('event', 'price_list_pro_clicked');
    window.open("https://www.chargeprice.net")
  }
}

