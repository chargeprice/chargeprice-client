
import JsonApiDeserializer from '../helper/json_api_deserializer.js'
import JsonApiSerializer from '../helper/jsonApiSerializer.js'
import { evsesOf } from '../helper/liveStatus';

// Shared by all instances, the unit prices don't change while the page is open
const tariffDetailsCache = {};

export default class StationTariffs {

  constructor(depts){
    this.translation = depts.translation();
    this.customConfig = depts.customConfig();
    this.base_url = process.env.CHARGEPRICE_API_URL;
    this.apiKey = process.env.CHARGEPRICE_API_KEY;

    this.defaultPlugs = ["type1","type2","schuko","type3"];
  }

  async getTariffsOfStation(station,options){
    
    const url = `${this.base_url}/v1/charge_prices`;
    const body = this.buildPriceJsonApiRequestBody(station,options);
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept-Language": this.translation.currentLocaleOrFallback(),
        "Api-Key": this.apiKey
      },
      body: body,
    })
    
    if(response.status != 200) throw "Error in request";

    return new JsonApiDeserializer(response).deserialize();
  }

  // Unit prices (price components) of one tariff at one charge point of a station
  async getTariffDetails(stationId, chargePoint, tariffId){
    const cacheKey = [stationId, chargePoint.power, chargePoint.plug, tariffId].join("|");
    if(tariffDetailsCache[cacheKey]) return tariffDetailsCache[cacheKey];

    const url = `${this.base_url}/v1/tariff_details`;
    const body = {
      data: {
        attributes: {
          station: {
            id: [stationId],
            charge_point: { power: chargePoint.power, plug: chargePoint.plug }
          },
          // parking_minute is not part of the API default
          filter: { dimensions: ["kwh", "session", "minute", "parking_minute"] }
        },
        relationships: {
          tariffs: { data: [{ id: tariffId, type: "tariff" }] }
        }
      }
    };

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Api-Key": this.apiKey
      },
      body: JSON.stringify(body),
    })

    if(response.status != 200) throw "Error in request";

    const details = (await new JsonApiDeserializer(response).deserialize()).data;
    const entry = details.find(d=>d.tariff && d.tariff.id == tariffId) || details[0] || null;
    const result = {
      segments: entry ? entry.restrictedSegments || [] : [],
      noPriceReason: entry ? entry.noPriceReason : null
    };

    tariffDetailsCache[cacheKey] = result;
    return result;
  }

  async getPricePreviewForStations(stations,options){
    const url = `${this.base_url}/v1/charge_prices/bulk`;
    const body = this.buildPricePreviewJsonApiRequestBody(stations,options);
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Api-Key": this.apiKey
      },
      body: JSON.stringify(body),
    })
    
    if(response.status != 200) throw "Error in request";

    return (await new JsonApiDeserializer(response).deserialize()).data;
  }

  async getStations(northEast, southWest,options){

    const { latitude, longitude, radius } = this.radiusFromBounds(northEast, southWest);

    const query = {}
    query["filter[latitude]"] = latitude;
    query["filter[longitude]"] = longitude;
    query["filter[radius]"] = radius;
    query["filter[dynamic_power]"] = true;

    if(options.cpoFilterChargeprice.length > 0){
      query["filter[operator.id]"] = options.cpoFilterChargeprice.join(",");
    }

    if(options.facilities && options.facilities.length > 0){
      query["filter[facilities]"] = options.facilities.join(",");
    }

    if(options.minPower) query["filter[charge_points.power.gte]"] = options.minPower;

    // Live status (charge_points.available_count) on the map, premium only
    if(options.availabilityOnMap) query["availability"] = true;

    // Mobile devices struggle with rendering many markers
    if(this.customConfig.isMobileOrTablet()) query["page[size]"] = 200;

    if(options.myVehicle){
      query["filter[charge_points.plug.in]"]= this.defaultPlugs.concat(options.myVehicle.dcChargePorts);
    }

    const url = `${this.base_url}/v1/charging_stations?${this.toQuery(query)}`;
    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        "Api-Key": this.apiKey
      }
    })
    
    if(response.status != 200) throw "Error in request";

    const apiResponse = await (new JsonApiDeserializer(response)).deserialize();
    const stations = apiResponse.data.map(station=>this.toStationDetailModel(station, options));
    return { stations: stations, meta: apiResponse.meta };
  }

  radiusFromBounds(northEast, southWest){
    const latitude = (northEast.latitude + southWest.latitude) / 2;
    const longitude = (northEast.longitude + southWest.longitude) / 2;
    const radius = this.haversineDistanceMeters(latitude, longitude, northEast.latitude, northEast.longitude);

    return { latitude, longitude, radius };
  }

  haversineDistanceMeters(lat1, lon1, lat2, lon2){
    const earthRadiusMeters = 6371000;
    const toRad = deg => deg * Math.PI / 180;

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);

    const a = Math.sin(dLat/2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon/2) ** 2;

    return 2 * earthRadiusMeters * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // Operator (CPO) name per station id, e.g. for the alternative charging stops of a trip
  async getOperatorNames(ids){
    // filter[id] accepts max. 50 ids per request
    const batches = [];
    for(let i = 0; i < ids.length; i += 50) batches.push(ids.slice(i, i + 50));
    const results = await Promise.all(batches.map(batch=>this.getOperatorNamesBatch(batch)));
    return Object.assign({}, ...results);
  }

  async getOperatorNamesBatch(ids){
    const query = { "filter[id]": ids.join(","), "page[size]": ids.length };
    const response = await fetch(`${this.base_url}/v1/charging_stations?${this.toQuery(query)}`, {
      headers: {
        "Content-Type": "application/json",
        "Api-Key": this.apiKey
      }
    });

    if(response.status != 200) throw "Error in request";

    const apiResponse = await (new JsonApiDeserializer(response)).deserialize();
    return apiResponse.data.reduce((memo, station)=>{
      memo[station.id] = (station.operator || {}).name || null;
      return memo;
    }, {});
  }

  async getStationDetails(id,options){
    // options.availability: "true" (live status of all sources, premium), "limited" (only own OCPI & open data, free)
    // or none. options.usage: include the typical utilization per weekday and hour.
    const query = {};
    if(options.availability) query.availability = options.availability;
    if(options.usage) query.usage = true;
    const url = `${this.base_url}/v1/charging_stations/${id}?${this.toQuery(query)}`;
    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        "Api-Key": this.apiKey,
        "Accept-Language": this.translation.currentLocaleOrFallback(),
      }
    })
    
    if(response.status != 200) throw "Error in request";

    const apiResponse = await (new JsonApiDeserializer(response)).deserialize();
    return this.toStationDetailModel(apiResponse.data, options);
  }

  buildPriceJsonApiRequestBody(station,options){
    const jsonOptions = {
      currency: options.displayedCurrency,
      allow_unbalanced_load: options.allowUnbalancedLoad,
      provider_customer_tariffs: true,
      start_time: options.startTime,
      show_price_unavailable: true
    }

    if(options.myVehicle){
      jsonOptions.battery_range = options.batteryRange
      // Parking time: charge within the given total parking time (charging + idle), see charge_prices docs
      if(options.chargingMode == "parking_time"){
        jsonOptions.charging_mode = "parking_time";
        jsonOptions.duration = options.parkingDuration;
      }
    }
    else {
      jsonOptions.energy = options.kwh
      jsonOptions.duration = options.duration
    }

    return JSON.stringify({
      data: {
        type: "charge_price_request",
        attributes: {
          data_adapter: station.dataAdapter,
          station: {
            latitude: station.latitude,
            longitude: station.longitude,
            network: station.networkId,
            country: station.country,
            charge_points: station.chargePoints.filter(cp=>cp.supportedByVehicle)
          },
          options: jsonOptions,
          charge_card_ids: station.chargeCardIds || [],
        },
        relationships: this.buildRelationships(station,options)
      }
    });
  }

  buildRelationships(station, options){
    const tariffRefs = options.myTariffs.map(t=>{ return {id: t.id, type: t.type } }) ;
    const rels = {
      tariffs: { data: tariffRefs, meta: { include: "always" } }
    };
    if(options.myVehicle){
      rels["vehicle"] = {
        data: { 
          id: options.myVehicle.id, 
          type: options.myVehicle.type
        }
      }
    }
    return rels;
  }

  toStationDetailModel(data, options){

    const vehicle = options.myVehicle;

    return {
      dataAdapter:       "chargeprice",
      id:                data.id,
      name:              data.name,
      network:           (data.operator || {}).name,
      networkId:         (data.operator || {}).id,
      address:           data.address,
      longitude:         data.longitude,
      latitude:          data.latitude,
      isFreeCharging:    data.freeCharging,
      isFreeParking:     data.freeParking,
      priceDescription:  "",
      country:           data.country,
      chargePoints:      data.chargePoints.map((cp,idx) => this.parseChargePoint(cp,idx, vehicle)),
      faultReported:     false,
      branding:          data.meta.branding,
      parkingDescription: data.parkingDescription,
      sourceLabel:      data.sourceLabel,
      facilities:        data.facilities || [],
    }
  }

  buildPricePreviewJsonApiRequestBody(stations,options){
    const body = {
      type: "bulk_price_preview_request",
      battery_range: options.batteryRange,
      start_time: options.startTime,
      currency: options.displayedCurrency,
      allow_unbalanced_load: options.allowUnbalancedLoad,
      include_direct_payment: true,
      vehicle: options.myVehicle,
      tariffs: options.myTariffs,
      charging_stations: stations.map(s=>{ return {id: s.id, type: "charging_station"} })
    }

    // Parking time: prices for charging within the total parking time (charging + idle), see charge_prices/bulk docs
    if(options.chargingMode == "parking_time"){
      body.charging_mode = "parking_time";
      body.duration = Math.round(options.parkingDuration);
    }

    return new JsonApiSerializer(body,["vehicle","tariffs","charging_stations"]).serialize();
  }

  parseChargePoint(hash,idx, vehicle){
    return {
      id: String(idx), 
      power: hash.power,
      plug:  hash.plug,
      availableCount: hash.available_count,
      count: hash.count,
      evseIds: hash.evse_ids || [],
      energyType: hash.energy_type,
      inactivityWarning: !!hash.inactivity_warning,
      usage: hash.usage || null,
      evses: evsesOf(hash),
      supportedByVehicle: this.supportedCharger(vehicle, hash)
    }
  }

  supportedCharger(vehicle, hash){
    if(!vehicle){
      return true;
    }
    else {
      const isDefaultPort = this.defaultPlugs.includes(hash.plug);
      const isSupportedFastCharger = vehicle.dcChargePorts.includes(hash.plug);
  
      return isDefaultPort || isSupportedFastCharger;
    }
  }

  toQuery(hash) {
    var esc = encodeURIComponent;
    return Object.keys(hash).map(k => esc(k) + '=' + esc(hash[k])).join('&');
  }
}