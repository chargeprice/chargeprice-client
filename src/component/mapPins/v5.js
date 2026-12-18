export default class MapPinsV2 {
  
  constructor(){
    this.priceIconWidth = 33;
    this.priceIconHeight = 25;
    this.acColor = "#c2e3fd";
    this.dcColor = "#0497ff";
    this.hpcColor = "#006cb8";
    // Same gold as the promoted station pin (pin_gold.svg)
    this.goldColor = "#c79b28";

    // green: #17a572
    // orange: #ff8228
    // red: #f74a56

    // Power Limits
    this.dcLimitLowerLimit = 50;
    this.hpcLimitLowerLimit = 150;
    
    // Price Classes
    this.priceClass2LowerLimit = 1.1;
    this.priceClass3LowerLimit = 1.25;

    this.baseZIndex = 500;
  }

  buildHtml(model, cheapestPrice, pricePreview){
    const countBadge = this.countBadgeValue(model);
    const highestPower = this.highestPower(model);
    const price = this.displayedPrice(pricePreview);
    const cents = price ? this.displayedCents(pricePreview) : null;
    const mainValue = cents != null ? cents : (price || highestPower);
    const unit = cents != null ? this.centUnit(pricePreview.currency) : (price ? pricePreview.currency : "kW");
    const pinFile = model.branding? "pin_gold" : (price ? this.pinForPrice(pricePreview.pricePerKWh, cheapestPrice) : this.pinForPower(highestPower));
    const mainTextColor = price ? "#fff" : this.textColorForPower(highestPower);

    let html = `<div class="cp-map-poi-marker cp-map-poi-marker-v2">
      ${!price && model.branding ? 
        `<div class="promotion" style="background-image: url('${model.branding.map_pin_icon_url}')"></div>` :
        cents != null ?
        `<div class="price price-cents" style="color: ${mainTextColor}; ${model.branding ? "top: 7px;" :""}">
          <span class="value">${mainValue}</span><span class="unit">${unit}</span>
        </div>` :
        `<div class="price" style="color: ${mainTextColor}; ${model.branding ? "top: 5px;" :""}">
          <span class="value">${mainValue}</span>
          <span class="unit w3-block">${unit}</span>
        </div>`
        }
      ${price || model.branding ? 
        `<div class="power-badge" style="background: ${this.colorForPower(highestPower)}; color: ${this.textColorForPower(highestPower)}; ${model.branding ? "width: 40px;" : "" }">
          ${highestPower}<span style="font-size: 0.8em"> kW</span>
        </div>` : ""}
      ${countBadge ? `<div class="count-badge" style="${this.countBadgeStyle(countBadge)}">${countBadge.value}</div>` : ""}
      <img class="pin" src="img/markers/V5/${pinFile}.svg?t=1" />
    </div>`;

    const sizeFactor = model.branding ? 1.2 : 1;

    return {
      html: html,
      width: this.priceIconWidth * sizeFactor,
      height: this.priceIconHeight * sizeFactor,
      zIndex: this.baseZIndex + this.zIndex(model, highestPower, pricePreview, cheapestPrice)*100
    }
  }

  buildDotHtml(model){
    const highestPower = this.highestPower(model);
    const size = 12;

    const color = model.branding ? this.goldColor : this.colorForPower(highestPower);
    let border = "";
    // Promoted stations stand out with a thicker white border
    if(model.branding) border = "border: 1.5px solid #fff;";
    // Light AC dots are hard to see on the map without a dark border
    else if(color == this.acColor) border = `border: 1.5px solid ${this.hpcColor}; box-shadow: 0 0 4px rgba(0, 0, 0, 0.8);`;

    const html = `<div class="cp-map-dot-marker-dot" style="background: ${color}; ${border}"></div>`;

    return {
      html: html,
      width: size,
      height: size,
      zIndex: this.baseZIndex + this.zIndex(model, highestPower, null, null)*100
    }
  }

  highestPower(model){
    return model.chargePoints.reduce((memo,cp)=>cp.power > memo ? cp.power : memo,0);
  }

  colorForPower(power){
    if(power < this.dcLimitLowerLimit) return this.acColor;
    else if(power < this.hpcLimitLowerLimit) return this.dcColor;
    else return this.hpcColor;
  }

  textColorForPower(power){
    if(power < this.dcLimitLowerLimit) return "#000";
    else if(power < this.hpcLimitLowerLimit) return "#fff";
    else return "#fff";
  }

  pinForPower(power){
    if(power < this.dcLimitLowerLimit) return "pin";
    else if(power < this.hpcLimitLowerLimit) return "pin_dc";
    return "pin_hpc";
  }

  // Stations with a price that isn't in the most expensive (red) class
  isPriceHighlighted(model, pricePreview, cheapestPrice){
    if(pricePreview == null) return false;
    if(model.branding) return true;
    return this.pinForPrice(pricePreview.pricePerKWh, cheapestPrice) != "pin_red";
  }

  pinForPrice(price, cheapestPrice){
    if(price <= cheapestPrice * 1.1) return "pin_green";
    else if(price <= cheapestPrice * 1.25) return "pin_orange";
    else return "pin_red";
  }

  // { value, available }: available is true/false with the live status (premium), otherwise null.
  // With the live status the badge shows available / total charge points, e.g. "1/2", also at AC stations.
  countBadgeValue(model){
    const liveStatus = this.liveStatusCounts(model);
    if(liveStatus) return { value: `${liveStatus.available}/${liveStatus.total}`, available: liveStatus.available >= 1 };

    const fastChargerCount = this.fastChargerCount(model);
    return fastChargerCount > 1 ? { value: fastChargerCount, available: null } : null;
  }

  countBadgeStyle(countBadge){
    if(countBadge.available === true) return "background: #17a572; color: #fff; border-color: #fff;";
    if(countBadge.available === false) return "background: #f74a56; color: #fff; border-color: #fff;";
    return "";
  }

  // Available and total charge points of the fast chargers or, at AC stations, of all supported charge points.
  // Only charge points with a known live status are counted, so both numbers refer to the same charge points.
  // null if the live status is unknown for all of them.
  liveStatusCounts(model){
    const supported = model.chargePoints.filter(cp=>cp.supportedByVehicle);
    const fastChargers = supported.filter(cp=>cp.power >= this.dcLimitLowerLimit);
    const relevant = fastChargers.length > 0 ? fastChargers : supported;
    const known = relevant.filter(cp=>cp.availableCount != null);
    if(known.length == 0) return null;
    return {
      available: known.reduce((sum,cp)=>sum + cp.availableCount, 0),
      total: known.reduce((sum,cp)=>sum + cp.count, 0)
    };
  }

  zIndex(model, maxPower, pricePreview, cheapestPrice){
    if(model.branding) return 7;

    if(pricePreview){
      const price = pricePreview.pricePerKWh;
      if(price <= cheapestPrice * 1.1) return 6;
      else if(price <= cheapestPrice * 1.25) return 5;
      else return 4;
    }
    else {
      if(maxPower >= this.hpcLimitLowerLimit) return 3;
      else if(maxPower >= this.dcLimitLowerLimit) return 2;
      else return 1;
    }
  }

  displayedPrice(pricePreview){
    if(pricePreview == null) return null;
    const priceValue = pricePreview.pricePerKWh
    if(priceValue >= 100){
      return priceValue.toFixed(0);
    }
    else if(priceValue >= 10){
      return priceValue.toFixed(1);
    }
    else{
      return priceValue.toFixed(2);
    }
  }

  // Prices below 1 EUR, CHF or GBP are shown in cents, e.g. "47ct" instead of "0.47 EUR". null otherwise.
  displayedCents(pricePreview){
    if(!["EUR","CHF","GBP"].includes(pricePreview.currency)) return null;
    const cents = Math.round(pricePreview.pricePerKWh * 100);
    return cents < 100 ? cents : null;
  }

  // Rappen for CHF, pence for GBP, cents for EUR
  centUnit(currency){
    if(currency == "CHF") return "Rp";
    if(currency == "GBP") return "p";
    return "ct";
  }

  fastChargerCount(model){
    return model.chargePoints.reduce((sum,value)=> value.supportedByVehicle && value.power >= 50 ? sum + value.count : sum,0);
  }
}