// Vehicle data the API doesn't provide yet, until it is added there. Both files are in assets/data
// and loaded only when the vehicle menu opens; regenerate them when the sources change.
// - total battery (kWh): from the "EV Data List" sheet (column "Battery size"), matched to the API
//   vehicles by brand + model + year + variant (vehicle-batteries.json, by vehicle id).
// - photo: one freely licensed photo per model (brand + model), the lead image of the model's Wikipedia
//   article when it is on Wikimedia Commons with a free licence (vehicle-photos.json). The credit and
//   licence are always shown next to the photo.

// Photos chosen by hand, they win over the automatic ones (by vehicle id)
const PHOTO_OVERRIDES = {
  // Kia EV6 GT (2022): a photo of the GT itself
  "bed10129-2358-4703-8366-b9b65750fe94": {
    url: "https://upload.wikimedia.org/wikipedia/commons/thumb/d/dc/Kia_EV6_GT_IMG_8171.jpg/960px-Kia_EV6_GT_IMG_8171.jpg",
    credit: "Alexander-93",
    license: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/wiki/File:Kia_EV6_GT_IMG_8171.jpg"
  }
};

// Photos chosen by hand per model ("brand|model" as the API names them), found with Openverse.
// They win over the automatic ones.
const MODEL_PHOTOS = {
  "Abarth|500e": {
    url: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2b/Abarth_500e_IMG_7996_without_dealer-stickers_2023.jpg/960px-Abarth_500e_IMG_7996_without_dealer-stickers_2023.jpg",
    credit: "Alexander-93",
    license: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/w/index.php?curid=141249151"
  },
  "Abarth|600e": {
    url: "https://upload.wikimedia.org/wikipedia/commons/thumb/e/ec/Abarth_600e_Scorpionissima_Auto_Zuerich_2024_DSC_6149.jpg/960px-Abarth_600e_Scorpionissima_Auto_Zuerich_2024_DSC_6149.jpg",
    credit: "Alexander-93",
    license: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/w/index.php?curid=154988996"
  }
};

let data = { batteries: null, photos: null };
let loading = null;

function loadJson(url){
  return fetch(url).then(r=>r.ok ? r.json() : {}).catch(()=>({}));
}

// Loads both files once; resolves when they are available (empty on error)
export function loadVehicleExtras(){
  if(!loading){
    loading = Promise.all([loadJson("data/vehicle-batteries.json"), loadJson("data/vehicle-photos.json")])
      .then(([batteries, photos])=>{ data = { batteries, photos }; return data; });
  }
  return loading;
}

export function vehicleExtras(vehicle){
  if(!vehicle) return { totalBatterySize: null, photo: null };
  const photos = data.photos || {};
  return {
    totalBatterySize: data.batteries ? data.batteries[vehicle.id] || null : null,
    photo: PHOTO_OVERRIDES[vehicle.id] || MODEL_PHOTOS[`${vehicle.brand}|${vehicle.model}`] || photos[`${vehicle.brand}|${vehicle.model}`] || null
  };
}
