import { html, nothing } from 'lit-html';

// Vehicle brand logos, by order of preference:
// 1. car-logos-dataset (colored logos, MIT licence), pinned to one commit
// 2. simple-icons (monochrome, CC0), for brands the dataset doesn't have
// 3. the brand's official website icon, for small brands (domains checked by hand: the site names the brand)
// Brands without any verified logo show their initials.
const CAR_LOGOS = "https://cdn.jsdelivr.net/gh/filippofilip95/car-logos-dataset@e3abce1356030bda9f4a611f632d96127ae1a93a/logos/optimized";
const SIMPLE_ICONS = "https://cdn.jsdelivr.net/npm/simple-icons@16.41.0/icons";

// Brand name as the API gives it -> slug in car-logos-dataset
const CAR_LOGO_SLUGS = {"Abarth":"abarth","Aiways":"aiways","Aixam":"aixam","Alfa Romeo":"alfa-romeo","Alpine":"alpine","Artega":"artega","Audi":"audi","BMW":"bmw","BYD":"byd","Cadillac":"cadillac","Changan":"changan","Chery Automobile":"chery","Chevrolet":"chevrolet","Chrysler":"chrysler","Citroen":"citroen","Cupra":"cupra","DS":"ds","Dacia":"dacia","Dodge":"dodge","Dongfeng":"dongfeng","Ferrari":"ferrari","Fiat":"fiat","Fisker":"fisker","Ford":"ford","GAC":"gac-group","GMC":"gmc","GWM":"great-wall","Geely":"geely","Genesis":"genesis","Honda":"honda","Hongqi":"hongqi","Hyundai":"hyundai","Jac":"jac","Jaecoo":"jaecoo","Jaguar":"jaguar","Jeep":"jeep","KGM":"kgm","Kia":"kia","Lancia":"lancia","Landrover":"land-rover","Leapmotor":"leapmotor","Lexus":"lexus","Lotus":"lotus","Lucid air":"lucid","Lynk&Co":"lynk-and-co","MAN":"man","MG":"mg","Maserati":"maserati","Maxus":"maxus","Mazda":"mazda","Mercedes Benz":"mercedes-benz","Mini":"mini","Mitsubishi":"mitsubishi","Nio":"nio","Nissan":"nissan","Omoda":"omoda","Opel":"opel","Ora":"ora","Peugeot":"peugeot","Polestar":"polestar","Porsche":"porsche","Renault":"renault","Rivian":"rivian","Scania Group":"scania","Seat":"seat","Skoda":"skoda","Smart":"smart","Ssangyong":"ssangyong","Subaru":"subaru","Suzuki":"suzuki","Tata Motors":"tata","Tesla":"tesla","Toyota":"toyota","Vauxhall":"vauxhall","Vinfast":"vinfast","Volkswagen VW":"volkswagen","Volvo":"volvo","Voyah Free":"voyah","Wuling":"wuling","Xiaomi":"xiaomi","Xpeng":"xpeng","Zeekr":"zeekr","iveco":"iveco","levc tx":"levc","ligier":"ligier"};

const SIMPLE_ICON_SLUGS = { "Huawei": "huawei" };

// Official websites, checked on 17.12.2026 (the homepage names the brand)
const BRAND_SITES = {"DR Automobiles":"drautomobiles.it","Easy-Watts":"easy-watts.fr","Elaris":"elaris.eu","Energica":"energicamotor.com","Eon Motors":"eonmotors.com","Harley-Davidson":"harley-davidson.com","Microlino":"microlino-car.com","Murtas Motorcycles":"murtasmotorcycles.com","Niu":"niu.com","Stark Future":"starkfuture.com","Streetscooter":"streetscooter.com","Zero motorcycles":"zeromotorcycles.com","cake":"ridecake.com","togg":"togg.com.tr"};

export function initials(name){
  const words = (name || "?").split(/[\s\-_.+/&]+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || "?").slice(0, 2)).toUpperCase();
}

// Stable color per name, for logos made of initials
export function nameColor(name){
  let hash = 0;
  for(const ch of name || "") hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${hash}, 45%, 42%)`;
}

export function brandLogoUrl(brand){
  const name = (brand || "").trim();
  if(CAR_LOGO_SLUGS[name]) return `${CAR_LOGOS}/${CAR_LOGO_SLUGS[name]}.png`;
  if(SIMPLE_ICON_SLUGS[name]) return `${SIMPLE_ICONS}/${SIMPLE_ICON_SLUGS[name]}.svg`;
  if(BRAND_SITES[name]) return `https://www.google.com/s2/favicons?domain=${BRAND_SITES[name]}&sz=128`;
  return null;
}

export function brandLogoTemplate(brand){
  const url = brandLogoUrl(brand);
  return html`
    <span class="brand-logo" title="${brand}">
      <span class="brand-logo-initials">${initials(brand)}</span>
      ${url ? html`<img src="${url}" alt="" referrerpolicy="no-referrer" loading="lazy" crossorigin="${url.startsWith("https://cdn.jsdelivr.net/") ? "anonymous" : nothing}"
        @load="${e=>onLogoLoaded(e.target)}" @error="${e=>{ e.target.style.visibility = "hidden"; }}">` : ""}
    </span>
  `;
}

// Light logos (white on transparent, e.g. Lucid) are invisible on the white circle:
// they get a dark circle instead. The result is cached per URL.
const lightLogos = {};

function onLogoLoaded(img){
  img.style.visibility = "visible";
  if(!(img.src in lightLogos)) lightLogos[img.src] = isLightLogo(img);
  img.parentElement.classList.toggle("brand-logo-dark", lightLogos[img.src]);
  // Long word marks (e.g. Lucid, Jaecoo) get the full width of the circle
  img.parentElement.classList.toggle("brand-logo-wide", img.naturalWidth / img.naturalHeight > 2.5);
}

function isLightLogo(img){
  try {
    const size = 32;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;
    let visible = 0, light = 0;
    for(let i = 0; i < data.length; i += 4){
      if(data[i + 3] < 64) continue;
      visible++;
      if(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] > 225) light++;
    }
    // Mostly light pixels with transparency around them: the logo is meant for dark backgrounds
    return visible > 0 && visible < size * size * 0.9 && light / visible > 0.8;
  } catch(e) {
    return false; // image without CORS: can't be measured
  }
}
