import ManageMyTariffs from './manage_my_tariffs';
import ManageCpoFilter from './manage_cpo_filter';
import MyVehicle from './my_vehicle';
import VehicleSelectionSidebar from '../views/vehicleSelectionSidebar';
import RoutePlanner from '../views/routePlanner';
import StationPrices from './station_prices';
import ViewBase from './viewBase';
import UserProfile from './userProfile';
import FavoritesSidebar from './favoritesSidebar';
import { getMapFilters } from '../helper/mapFilters';
import Authorization from '../component/authorization';
import FetchAccessTokenWithProfile from '../useCase/fetchAccessTokenWithProfile.js';
import PremiumGate from './premiumGate.js';
import OpenFeedbackForm from '../useCase/openFeedbackForm.js';

export default class Sidebar extends ViewBase {

  constructor(depts, userSettings) {
    super(depts);
    this.depts = depts;
    this.translation= depts.translation();
    this.analytics = depts.analytics();
    this.urlModifier = depts.urlModifier();
    this.customConfig = depts.customConfig();
    this.settingsPrimitive = depts.settingsPrimitive();
    this.eventBus = depts.eventBus();
    this.currency = depts.currency();
    this.themeLoader = depts.themeLoader();
    this.premiumGate = new PremiumGate(depts, userSettings);
    this.feedback = new OpenFeedbackForm(depts, userSettings);
    this.manageMyTariffs = new ManageMyTariffs(this,depts, userSettings);
    this.cpoFilter = new ManageCpoFilter(this, depts);
    this.myVehicle = new MyVehicle(this,this.depts, userSettings);
    this.vehicleSelection = new VehicleSelectionSidebar(this, this.depts);
    this.routePlanner = new RoutePlanner(this, this.depts);
    this.stationPrices = new StationPrices(this,this.depts);
		this.userProfile = new UserProfile(this, this.depts, userSettings);
    this.favorites = new FavoritesSidebar(this, this.depts);
    this.userSettings = userSettings;
    this.loaded = false;
    // Incremented each time a station is opened, e.g. to track promoted tariffs once per open
    this.stationOpenId = 0;
    this.rootId = "sidebar";
    // Sidebars that only premium users can open (the wallet is open, but adding tariffs is premium)
    this.premiumSidebars = [];

    this.sidebarContent = {
      "info": {
        header: this.translation.get("infoHeader"),
        contentId: "infoContent"
      },
      "prices": {
        header: this.translation.get("pricesHeader"),
        contentId: "pricesContent",
        onClosed: ()=>this.urlModifier.resetUrl()
      },
      "manageMyTariffs": {
        header: this.translation.get("manageMyTariffsHeader"),
        contentId: "manageMyTariffsContent",
        onClosed: ()=>this.optionsChanged(),
        onOpen: ()=>this.manageMyTariffs.render()
      },
      "cpoFilter": {
        header: this.translation.get("cpoFilterHeader"),
        contentId: "cpoFilterContent",
        onOpen: ()=>this.cpoFilter.render()
      },
      "vehicleSelection": {
        header: this.translation.get("myVehicle"),
        contentId: "vehicleSelectionContent",
        onOpen: ()=>this.vehicleSelection.open()
      },
      "favorites": {
        header: this.translation.get("favHeader"),
        contentId: "favoritesContent",
        onOpen: ()=>this.favorites.open()
      },
			"userProfile": {
				header: this.translation.get("authProfileSettingsHeader"),
				contentId: "userProfileContent",
				onOpen: () => this.userProfile.render(),
			}
    };

    this.currentSidebarContentKey = null;

    this.close();
    this.hideAllSidebarContent();
    this.registerEvents();

    this.loaded = true;
  }

	injectMap(map) {
		this.userProfile.map = map;
	}

  registerEvents(){
    this.eventBus.subscribe("sidebar.change",(payload)=>this.open(payload.sidebar));
  }

  chargingOptions(){
    const settingsModel = this.settingsView.getModel();
    return {
      duration: 0,
      kwh: 0,
      minPower: settingsModel.minPower,
      carACPhases: 3,
      allowUnbalancedLoad: !this.translation.showUnbalancedLoad(),
      batteryRange: this.stationPrices.getBatteryRange(),
      myTariffs: this.manageMyTariffs.getMyTariffs(),
      myVehicle: this.myVehicle.getVehicle(),
      displayedCurrency: this.currency.getDisplayedCurrency(),
      startTime: this.stationPrices.getStartTime(),
      chargePoint: this.stationPrices.getCurrentChargePoint(),
      cpoFilterChargeprice: this.cpoFilter.getSelectedCpoIds(),
      facilities: settingsModel.facilities,
      isPro: settingsModel.isPro,
      isMobilePremium: settingsModel.isMobilePremium,
      pricesOnMap: !this.premiumGate.isRestricted(),
      mapFilters: getMapFilters(),
    }
  }

  showSettingsOnStart(){
    if(this.customConfig.isMobileOrTablet()) return;
    // Shown by default on desktop, unless the user hid it before
    if(this.settingsPrimitive.getBoolean("preferencesHidden", false)) this.closePreferences();
    else this.openPreferences();
  }

  openPreferences(){
    this.analytics.log('event', 'sidebar_opened',{sidebar_id: 'settings'});
    this.setPreferencesVisible(true);
  }

  closePreferences(){
    this.setPreferencesVisible(false);
  }

  setPreferencesVisible(isVisible){
    this.toggle("preferences", isVisible);
    this.getEl("map-row").classList.toggle("preferences-hidden", !isVisible);
    // On mobile the panel is an overlay and starts hidden anyway, so only remember the choice on desktop
    if(!this.customConfig.isMobileOrTablet()) this.settingsPrimitive.setBoolean("preferencesHidden", !isVisible);
    // The map takes over the freed space (desktop), so it needs to recalculate its size
    window.dispatchEvent(new Event('resize'));
  }

  showStation(station){
    this.stationPrices.showStation(station, this.chargingOptions());

    this.open("prices", station.name);
  }

  updateStationPrice(station,prices,options){
    this.stationPrices.updateStationPrice(station,prices,options)
  }

  onOptionsChanged(callback){
    this.optionsChangedCallback = callback;
  }

  optionsChanged(){
    const options = this.chargingOptions();

    // Ensure everything is loaded
    if(!options.myVehicle){
      return;
    }

    if(this.optionsChangedCallback) this.optionsChangedCallback();
  }

  async open(contentKey, headerOverride) {
    if(contentKey != "manageMyTariffs") this.returnToStationHeader = null;
    if(this.premiumSidebars.includes(contentKey) && this.premiumGate.isRestricted()){
      this.premiumGate.showPremiumScreen(contentKey);
      return;
    }

    this.analytics.log('event', 'sidebar_opened',{sidebar_id: contentKey});

    this.show(this.rootId)

    const content = this.sidebarContent[contentKey];
    this.getEl("sidebarHeader").innerText = headerOverride || content.header;

    this.hideOldContent();
    this.show(content.contentId);
    this.currentSidebarContentKey = contentKey;
    if(content.onOpen) content.onOpen();
  }

  async showMyTariffs(){
    // Opened from a station: going back shows the station again
    this.returnToStationHeader = this.currentSidebarContentKey == "prices" ? this.getEl("sidebarHeader").innerText : null;

    // TODO: Disable later
    const allow = true; //!this.themeLoader.isDefaultTheme() || await this.loggedIn()

    if(allow) this.open("manageMyTariffs");
    else new Authorization(this.depts).render();
  }

  onReturnedToStation(callback){
    this.returnedToStationCallback = callback;
  }

  close() {
    const returnToStationHeader = this.returnToStationHeader;
    this.returnToStationHeader = null;
    if(returnToStationHeader != null && this.currentSidebarContentKey == "manageMyTariffs"){
      this.open("prices", returnToStationHeader);
      // The wallet might have changed
      if(this.returnedToStationCallback) this.returnedToStationCallback();
      return;
    }

    this.hide(this.rootId)
    this.hideOldContent();
  }

  hideOldContent(){
    if (this.currentSidebarContentKey) {
      const oldContent = this.sidebarContent[this.currentSidebarContentKey];
      this.hide(oldContent.contentId);
      if(oldContent.onClosed) oldContent.onClosed();
      this.currentSidebarContentKey=null;
    }
  }

  hideAllSidebarContent() {
    for (var key in this.sidebarContent) {
      const content = this.sidebarContent[key];
      this.hide(content.contentId);
    }
  }

  async isLoggedIn(){
    if(this.loggedInProfile) return true;

    try {
      const tokenWithProfile = await new FetchAccessTokenWithProfile(this.depts).run();
      this.loggedInProfile = tokenWithProfile.profile;
    }
    catch(error){
      // Not logged in
    }

    return !!this.loggedInProfile;
  }
}
