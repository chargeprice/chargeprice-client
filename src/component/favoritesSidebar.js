import { html, render } from 'lit-html';
import ViewBase from './viewBase';
import Authorization from './authorization';
import { brandLogoTemplate } from '../helper/brandLogo';
import { getFavorites, toggleFavorite, onFavoritesChanged } from '../helper/favorites';

// "Favorites" page of the right panel: stations, EVs and saved trips
export default class FavoritesSidebar extends ViewBase {
  constructor(sidebar, depts){
    super(depts);
    this.sidebar = sidebar;
    this.repoVehicle = depts.vehicle();
    this.tab = "pois";
    this.isLoggedIn = false;
    onFavoritesChanged(()=>{ if(this.sidebar.currentSidebarContentKey == "favorites") this.rerender(); });
  }

  async open(){
    this.rerender();
    this.isLoggedIn = await this.loggedIn();
    if(this.isLoggedIn) await this.sidebar.routePlanner.loadSavedTrips(true);
    this.rerender();
  }

  rerender(){ render(this.template(), this.getEl("favoritesContent")); }

  template(){
    const favorites = getFavorites();
    const trips = this.sidebar.routePlanner.savedTrips;
    const tabs = [
      ["pois", "fa-charging-station", this.t("favStations"), favorites.pois.length],
      ["evs", "fa-car", this.t("favEvs"), favorites.evs.length],
      ["trips", "fa-route", this.t("favTrips"), trips.length]
    ];
    return html`
      <div class="account-page">
        <nav class="account-nav fav-nav" role="tablist">
          ${tabs.map(([id, icon, label, count])=>html`
            <button type="button" role="tab" aria-selected="${this.tab == id}" class="account-nav-item ${this.tab == id ? "active" : ""}"
              @click="${()=>{ this.tab = id; this.rerender(); }}">
              <i class="fa ${icon}"></i><span>${label} (${count})</span>
            </button>`)}
        </nav>
        <div class="fav-list">
          ${this.tab == "pois" ? this.poisTemplate(favorites.pois) : ""}
          ${this.tab == "evs" ? this.evsTemplate(favorites.evs) : ""}
          ${this.tab == "trips" ? this.tripsTemplate(trips) : ""}
        </div>
      </div>
    `;
  }

  emptyTemplate(text, action, label){
    return html`
      <div class="fav-empty">
        <i class="fa fa-heart"></i><p>${text}</p>
        ${action ? html`<button class="w3-btn pc-secondary w3-round" @click="${action}">${label}</button>` : ""}
      </div>`;
  }

  removeButton(action){
    return html`<button type="button" class="fav-heart active" title="${this.t("favRemove")}" aria-label="${this.t("favRemove")}"
      @click="${e=>{ e.stopPropagation(); action(); }}"><i class="fa fa-heart"></i></button>`;
  }

  poisTemplate(pois){
    if(pois.length == 0) return this.emptyTemplate(this.t("favStationsEmpty"));
    return pois.map(poi=>html`
      <div class="fav-card cp-clickable" @click="${()=>this.depts.eventBus().publish("favorite.station", poi)}">
        <span class="fav-power ${poi.maxPower >= 150 ? "high" : poi.maxPower >= 50 ? "mid" : "low"}">${poi.maxPower}<small>kW</small></span>
        <span class="fav-text"><strong>${poi.name}</strong><span>${[poi.network, poi.address].filter(Boolean).join(" · ")}</span></span>
        ${this.removeButton(()=>toggleFavorite("pois", poi))}
      </div>`);
  }

  evsTemplate(evs){
    if(evs.length == 0) return this.emptyTemplate(this.t("favEvsEmpty"), ()=>this.sidebar.open("vehicleSelection"), this.t("evChoose"));
    const current = this.sidebar.myVehicle.getVehicle();
    return evs.map(ev=>html`
      <div class="fav-card cp-clickable" @click="${()=>this.onSelectEv(ev)}">
        ${brandLogoTemplate(ev.brand)}
        <span class="fav-text"><strong>${ev.brand} ${ev.model}</strong>
          <span>${[ev.variant, ev.releaseYear, `${ev.usableBatterySize} kWh`].filter(Boolean).join(" · ")}</span></span>
        ${current && current.id == ev.id ? html`<i class="fa fa-check pc-main-text" title="${this.t("evSelected")}"></i>` : ""}
        ${this.removeButton(()=>toggleFavorite("evs", ev))}
      </div>`);
  }

  async onSelectEv(ev){
    try { this.sidebar.myVehicle.vehicleChanged(await this.repoVehicle.find(ev.id)); }
    catch(error) { console.error(error); }
    this.rerender();
  }

  tripsTemplate(trips){
    const planner = this.sidebar.routePlanner;
    if(!this.isLoggedIn) return this.emptyTemplate(this.t("favTripsLogin"), ()=>new Authorization(this.depts).render(), this.t("authLogInBtnText"));
    if(this.sidebar.premiumGate.isRestricted()) return this.emptyTemplate(this.t("favTripsPremium"), ()=>this.sidebar.premiumGate.showPremiumScreen("favorites_trips"), this.t("accountGetPremium"));
    if(trips.length == 0) return this.emptyTemplate(this.t("favTripsEmpty"), ()=>this.openPlanner(), this.t("routePlannerHeader"));
    return trips.map(trip=>html`
      <div class="fav-card cp-clickable" @click="${()=>{ this.openPlanner(); planner.onOpenSavedTrip(trip); }}">
        <span class="brand-logo fav-trip-icon"><i class="fa fa-route"></i></span>
        <span class="fav-text"><strong>${trip.start} → ${trip.destination}</strong>
          <span>${planner.formatDistance(trip.totalDistance)} · ${this.h().time(trip.totalDuration)} · ${planner.chargeStopsText(trip.chargeStopCount)}</span></span>
        ${this.removeButton(async ()=>{ await planner.onDeleteSavedTrip(trip); this.rerender(); })}
      </div>`);
  }

  openPlanner(){
    this.sidebar.close();
    this.sidebar.openPreferences();
    this.getEl("preferences-tab-route").click();
  }
}
