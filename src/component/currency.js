export default class Currency {
  constructor(depts) {
    this.currencies = ["EUR","CHF","CZK","DKK","GBP","HUF","ISK","PLN","SEK","NOK"].sort();
    this.defaultCurrencyPerLanguage = {
      "da": "DKK"
    }
    this.defaultCurrency = "EUR";

    this.translation = depts.translation();
    this.settingsKey = "displayedCurrency"
    this.selectedCurrency = this.getDetaultCurrency();
    this.initCurrencies();
  }

  getDetaultCurrency(){
    const language = this.translation.currentLocaleOrFallback();

    return this.defaultCurrencyPerLanguage[language] || this.defaultCurrency;
  }

  initCurrencies(){
    const saved = localStorage.getItem(this.settingsKey);
    // Ignore currencies that were removed in the meantime (e.g. HRK)
    if(saved && this.currencies.includes(saved)){
      this.selectedCurrency = saved;
    }
  }

  changeCurrency(value){
    this.selectedCurrency = value;
    localStorage.setItem(this.settingsKey,this.selectedCurrency);
  }

  getDisplayedCurrency(){
    return this.selectedCurrency;
  }
  
  getAvailableCurrencies(){
    return this.currencies;
  }
}