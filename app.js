// WeatherLive - Real-time Weather App with Open-Meteo API Integration
class WeatherApp {
    constructor() {
        this.isMetric = true;
        this.currentWeatherData = null;
        this.recentSearches = this.loadRecentSearches();
        this.searchTimeout = null;
        this.weatherCache = new Map();
        this.cacheTimeout = 10 * 60 * 1000; // 10 minutes
        this.lastAction = null;
        
        // API endpoints
        this.geocodingAPI = 'https://geocoding-api.open-meteo.com/v1/search';
        this.weatherAPI = 'https://api.open-meteo.com/v1/forecast';
        
        // Weather code mapping from Open-Meteo
        this.weatherCodes = {
            0: { description: "Clear Sky", icon: "☀️", background: "sunny" },
            1: { description: "Mainly Clear", icon: "🌤️", background: "partly-cloudy" },
            2: { description: "Partly Cloudy", icon: "⛅", background: "partly-cloudy" },
            3: { description: "Overcast", icon: "☁️", background: "cloudy" },
            45: { description: "Fog", icon: "🌫️", background: "foggy" },
            48: { description: "Depositing Rime Fog", icon: "🌫️", background: "foggy" },
            51: { description: "Light Drizzle", icon: "🌦️", background: "drizzle" },
            53: { description: "Moderate Drizzle", icon: "🌦️", background: "drizzle" },
            55: { description: "Dense Drizzle", icon: "🌧️", background: "rainy" },
            56: { description: "Light Freezing Drizzle", icon: "🌨️", background: "freezing" },
            57: { description: "Dense Freezing Drizzle", icon: "🌨️", background: "freezing" },
            61: { description: "Slight Rain", icon: "🌧️", background: "rainy" },
            63: { description: "Moderate Rain", icon: "🌧️", background: "rainy" },
            65: { description: "Heavy Rain", icon: "🌧️", background: "rainy" },
            66: { description: "Light Freezing Rain", icon: "🌨️", background: "freezing" },
            67: { description: "Heavy Freezing Rain", icon: "🌨️", background: "freezing" },
            71: { description: "Slight Snow", icon: "🌨️", background: "snowy" },
            73: { description: "Moderate Snow", icon: "❄️", background: "snowy" },
            75: { description: "Heavy Snow", icon: "❄️", background: "snowy" },
            77: { description: "Snow Grains", icon: "❄️", background: "snowy" },
            80: { description: "Slight Rain Showers", icon: "🌦️", background: "showers" },
            81: { description: "Moderate Rain Showers", icon: "🌦️", background: "showers" },
            82: { description: "Violent Rain Showers", icon: "🌧️", background: "rainy" },
            85: { description: "Slight Snow Showers", icon: "🌨️", background: "snowy" },
            86: { description: "Heavy Snow Showers", icon: "❄️", background: "snowy" },
            95: { description: "Thunderstorm", icon: "⛈️", background: "stormy" },
            96: { description: "Thunderstorm with Hail", icon: "⛈️", background: "stormy" },
            99: { description: "Heavy Thunderstorm with Hail", icon: "⛈️", background: "stormy" }
        };

        // Default cities for quick access
        this.defaultCities = [
            { name: "New York", country: "US", latitude: 40.7128, longitude: -74.0060 },
            { name: "London", country: "GB", latitude: 51.5074, longitude: -0.1278 },
            { name: "Paris", country: "FR", latitude: 48.8566, longitude: 2.3522 },
            { name: "Tokyo", country: "JP", latitude: 35.6762, longitude: 139.6503 },
            { name: "Sydney", country: "AU", latitude: -33.8688, longitude: 151.2093 },
            { name: "Mumbai", country: "IN", latitude: 19.0760, longitude: 72.8777 }
        ];

        this.init();
    }

    init() {
        this.bindEvents();
        this.updateDateTime();
        this.checkOnlineStatus();
        this.updateRecentSearchesDisplay();
        
        // Update time every minute
        setInterval(() => this.updateDateTime(), 60000);
        
        // Check online status
        window.addEventListener('online', () => this.handleOnlineStatus(true));
        window.addEventListener('offline', () => this.handleOnlineStatus(false));
        
        // Load default weather for New York
        this.loadWeatherForCity('New York', 40.7128, -74.0060, 'US');
    }

    bindEvents() {
        // Search functionality
        const searchInput = document.getElementById('searchInput');
        const searchBtn = document.getElementById('searchBtn');
        
        if (searchInput && searchBtn) {
            // Fix: Add focus event to clear input when user starts typing
            searchInput.addEventListener('focus', () => {
                // Clear the input when user focuses on it
                if (searchInput.value && searchInput.value.includes(',')) {
                    searchInput.value = '';
                }
            });

            searchInput.addEventListener('input', (e) => this.handleSearchInput(e));
            
            searchInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    this.performSearch(e.target.value);
                }
            });
            
            searchBtn.addEventListener('click', () => {
                this.performSearch(searchInput.value);
            });
        }

        // Location button
        const locationBtn = document.getElementById('locationBtn');
        if (locationBtn) {
            locationBtn.addEventListener('click', () => this.getCurrentLocationWeather());
        }

        // Unit toggle
        const unitToggle = document.getElementById('unitToggle');
        if (unitToggle) {
            unitToggle.addEventListener('click', () => this.toggleUnits());
        }

        // Refresh button
        const refreshBtn = document.getElementById('refreshBtn');
        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => this.refreshWeather());
        }

        // Retry button
        const retryBtn = document.getElementById('retryBtn');
        if (retryBtn) {
            retryBtn.addEventListener('click', () => this.retryLastAction());
        }

        // Popular cities
        document.querySelectorAll('.city-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                const cityName = chip.dataset.city;
                const countryCode = chip.dataset.country;
                const city = this.defaultCities.find(c => c.name === cityName && c.country === countryCode);
                if (city) {
                    this.loadWeatherForCity(city.name, city.latitude, city.longitude, city.country);
                }
            });
        });

        // Click outside to close suggestions
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.search-container')) {
                this.hideSuggestions();
            }
        });
    }

    updateDateTime() {
        const now = new Date();
        const dateOptions = { 
            weekday: 'long', 
            year: 'numeric', 
            month: 'long', 
            day: 'numeric' 
        };
        const timeOptions = {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
        };
        
        const currentDateEl = document.getElementById('currentDate');
        const currentTimeEl = document.getElementById('currentTime');
        
        if (currentDateEl) {
            currentDateEl.textContent = now.toLocaleDateString('en-US', dateOptions);
        }
        if (currentTimeEl) {
            currentTimeEl.textContent = now.toLocaleTimeString('en-US', timeOptions);
        }
    }

    checkOnlineStatus() {
        this.handleOnlineStatus(navigator.onLine);
    }

    handleOnlineStatus(isOnline) {
        const offlineIndicator = document.getElementById('offlineIndicator');
        if (offlineIndicator) {
            if (isOnline) {
                offlineIndicator.classList.add('hidden');
            } else {
                offlineIndicator.classList.remove('hidden');
            }
        }
    }

    async handleSearchInput(e) {
        const query = e.target.value.trim();
        
        if (this.searchTimeout) {
            clearTimeout(this.searchTimeout);
        }

        if (query.length >= 2) {
            this.searchTimeout = setTimeout(() => {
                this.searchCities(query);
            }, 300);
        } else {
            this.hideSuggestions();
        }
    }

    async searchCities(query) {
        if (!navigator.onLine) {
            this.hideSuggestions();
            return;
        }

        try {
            const url = `${this.geocodingAPI}?name=${encodeURIComponent(query)}&count=10&language=en&format=json`;
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error('Failed to fetch city suggestions');
            }
            
            const data = await response.json();
            this.showSuggestions(data.results || []);
        } catch (error) {
            console.error('Error searching cities:', error);
            this.hideSuggestions();
        }
    }

    showSuggestions(cities) {
        const suggestionsContainer = document.getElementById('searchSuggestions');
        
        if (cities.length > 0 && suggestionsContainer) {
            suggestionsContainer.innerHTML = cities.map(city => {
                const displayName = `${city.name}${city.admin1 ? `, ${city.admin1}` : ''}, ${city.country}`;
                return `
                    <div class="suggestion-item" data-lat="${city.latitude}" data-lon="${city.longitude}" data-name="${city.name}" data-country="${city.country_code}" data-display="${displayName}">
                        <div>
                            <div class="suggestion-main">${city.name}</div>
                            <div class="suggestion-country">${city.admin1 ? `${city.admin1}, ` : ''}${city.country}</div>
                        </div>
                    </div>
                `;
            }).join('');
            
            // Add click handlers
            suggestionsContainer.querySelectorAll('.suggestion-item').forEach(item => {
                item.addEventListener('click', () => {
                    const lat = parseFloat(item.dataset.lat);
                    const lon = parseFloat(item.dataset.lon);
                    const name = item.dataset.name;
                    const country = item.dataset.country;
                    
                    this.loadWeatherForCity(name, lat, lon, country);
                    this.hideSuggestions();
                    
                    // Clear and set the search input properly
                    const searchInput = document.getElementById('searchInput');
                    if (searchInput) {
                        searchInput.value = item.dataset.display;
                    }
                });
            });
            
            suggestionsContainer.classList.remove('hidden');
        } else {
            this.hideSuggestions();
        }
    }

    hideSuggestions() {
        const suggestionsContainer = document.getElementById('searchSuggestions');
        if (suggestionsContainer) {
            suggestionsContainer.classList.add('hidden');
        }
    }

    async performSearch(query) {
        if (!query.trim()) return;
        
        // Store the action for retry functionality
        this.lastAction = { type: 'search', query };
        
        this.showLoading();
        this.hideSuggestions();
        
        try {
            if (!navigator.onLine) {
                throw new Error('No internet connection');
            }

            const url = `${this.geocodingAPI}?name=${encodeURIComponent(query)}&count=1&language=en&format=json`;
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error('Failed to search for city');
            }
            
            const data = await response.json();
            
            if (data.results && data.results.length > 0) {
                const city = data.results[0];
                await this.loadWeatherForCity(city.name, city.latitude, city.longitude, city.country_code);
            } else {
                throw new Error('City not found');
            }
        } catch (error) {
            console.error('Search error:', error);
            this.hideLoading();
            
            let errorMessage = 'City not found. Please try a different search.';
            if (error.message.includes('internet') || error.message.includes('network')) {
                errorMessage = 'Please check your internet connection and try again.';
            }
            
            this.showError(errorMessage, 'Search Error');
        }
    }

    async loadWeatherForCity(cityName, latitude, longitude, countryCode) {
        // Store the action for retry functionality  
        this.lastAction = { 
            type: 'loadWeather', 
            cityName, 
            latitude, 
            longitude, 
            countryCode 
        };
        
        this.showLoading();
        
        try {
            if (!navigator.onLine) {
                throw new Error('No internet connection available');
            }

            const cacheKey = `${latitude},${longitude}`;
            const cached = this.weatherCache.get(cacheKey);
            
            // Check cache
            if (cached && (Date.now() - cached.timestamp) < this.cacheTimeout) {
                this.displayWeatherData(cached.data, cityName, countryCode, latitude, longitude);
                this.hideLoading();
                return;
            }
            
            // Build API URL with all required parameters
            const params = new URLSearchParams({
                latitude: latitude.toString(),
                longitude: longitude.toString(),
                current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure',
                daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset',
                timezone: 'auto',
                forecast_days: '7'
            });
            
            const url = `${this.weatherAPI}?${params.toString()}`;
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(`Weather API returned status ${response.status}`);
            }
            
            const weatherData = await response.json();
            
            // Validate response data
            if (!weatherData.current || !weatherData.daily) {
                throw new Error('Invalid weather data received');
            }
            
            // Cache the data
            this.weatherCache.set(cacheKey, {
                data: weatherData,
                timestamp: Date.now()
            });
            
            this.displayWeatherData(weatherData, cityName, countryCode, latitude, longitude);
            this.addToRecentSearches(`${cityName}, ${countryCode}`);
            this.hideLoading();
            
        } catch (error) {
            console.error('Error loading weather:', error);
            this.hideLoading();
            
            let errorMessage = 'Unable to fetch weather data. Please try again later.';
            let errorTitle = 'Weather Data Error';
            
            if (error.message.includes('internet') || error.message.includes('network')) {
                errorMessage = 'Please check your internet connection and try again.';
                errorTitle = 'Connection Error';
            }
            
            this.showError(errorMessage, errorTitle);
        }
    }

    displayWeatherData(data, cityName, countryCode, latitude, longitude) {
        const current = data.current;
        const daily = data.daily;
        
        // Clear and update search input properly
        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            searchInput.value = `${cityName}, ${countryCode}`;
        }
        
        // Get weather code info
        const weatherCode = current.weather_code;
        const weatherInfo = this.weatherCodes[weatherCode] || this.weatherCodes[0];
        
        // Update current weather
        this.updateElementText('currentCity', cityName);
        this.updateElementText('currentCountry', this.getCountryName(countryCode));
        this.updateElementText('currentTemp', Math.round(current.temperature_2m));
        this.updateElementText('currentDescription', weatherInfo.description);
        this.updateElementText('currentWeatherIcon', weatherInfo.icon);
        
        // Calculate feels like (simple approximation)
        const feelsLike = this.calculateFeelsLike(current.temperature_2m, current.relative_humidity_2m, current.wind_speed_10m);
        const feelsLikeEl = document.getElementById('feelsLike');
        if (feelsLikeEl) {
            feelsLikeEl.innerHTML = `Feels like <span>${this.formatTemperature(feelsLike)}</span>`;
        }
        
        // Update weather details
        this.updateElementText('humidity', current.relative_humidity_2m + '%');
        this.updateElementText('windSpeed', this.formatWindSpeed(current.wind_speed_10m));
        this.updateElementText('windDirection', this.getWindDirection(current.wind_direction_10m));
        this.updateElementText('pressure', Math.round(current.surface_pressure) + ' hPa');
        
        // Format sunrise/sunset times
        if (daily.sunrise && daily.sunset) {
            this.updateElementText('sunrise', this.formatTime(daily.sunrise[0]));
            this.updateElementText('sunset', this.formatTime(daily.sunset[0]));
        }
        
        // Update temperature unit display
        document.querySelectorAll('.temp-unit').forEach(el => {
            el.textContent = this.isMetric ? '°C' : '°F';
        });
        
        // Update forecast
        this.updateForecastDisplay(daily);
        
        // Update background and particles
        this.updateWeatherBackground(weatherInfo.background);
        this.createParticles(weatherInfo.background);
        
        // Store current data for refresh
        this.currentWeatherData = { 
            data, 
            cityName, 
            countryCode, 
            latitude, 
            longitude 
        };
        
        // Show weather content
        this.showWeatherContent();
    }

    updateForecastDisplay(daily) {
        const container = document.getElementById('forecastContainer');
        if (!container) return;
        
        const days = ['Today', 'Tomorrow'];
        
        container.innerHTML = daily.time.slice(0, 7).map((date, index) => {
            const weatherCode = daily.weather_code[index];
            const weatherInfo = this.weatherCodes[weatherCode] || this.weatherCodes[0];
            
            let dayName;
            if (index < 2) {
                dayName = days[index];
            } else {
                const forecastDate = new Date(date);
                dayName = forecastDate.toLocaleDateString('en-US', { weekday: 'short' });
            }
            
            const dateStr = new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            
            return `
                <div class="forecast-card card">
                    <div class="forecast-day">${dayName}</div>
                    <div class="forecast-date">${dateStr}</div>
                    <div class="forecast-icon">${weatherInfo.icon}</div>
                    <div class="forecast-temps">
                        <span class="temp-high">${this.formatTemperature(daily.temperature_2m_max[index])}</span>
                        <span class="temp-low">${this.formatTemperature(daily.temperature_2m_min[index])}</span>
                    </div>
                    <div class="forecast-description">${weatherInfo.description}</div>
                </div>
            `;
        }).join('');
    }

    async getCurrentLocationWeather() {
        const locationBtn = document.getElementById('locationBtn');
        if (!locationBtn) return;
        
        const originalText = locationBtn.innerHTML;
        locationBtn.innerHTML = '<span class="location-icon">🔄</span> Getting location...';
        locationBtn.disabled = true;

        try {
            const position = await this.getCurrentPosition();
            const { latitude, longitude } = position.coords;
            
            // Reverse geocode to get city name
            const cityData = await this.reverseGeocode(latitude, longitude);
            const cityName = cityData ? cityData.name : 'Current Location';
            const countryCode = cityData ? cityData.country_code : 'Unknown';
            
            await this.loadWeatherForCity(cityName, latitude, longitude, countryCode);
            
        } catch (error) {
            console.error('Geolocation error:', error);
            let message = 'Unable to get your location. ';
            if (error.code === 1) {
                message += 'Please allow location access and try again.';
            } else if (error.code === 2) {
                message += 'Location information unavailable.';
            } else {
                message += 'Please search for a city manually.';
            }
            this.showError(message, 'Location Error');
        } finally {
            locationBtn.innerHTML = originalText;
            locationBtn.disabled = false;
        }
    }

    getCurrentPosition() {
        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject(new Error('Geolocation not supported'));
                return;
            }
            
            navigator.geolocation.getCurrentPosition(resolve, reject, {
                enableHighAccuracy: true,
                timeout: 10000,
                maximumAge: 300000
            });
        });
    }

    async reverseGeocode(latitude, longitude) {
        try {
            const url = `${this.geocodingAPI}?latitude=${latitude}&longitude=${longitude}&count=1`;
            const response = await fetch(url);
            const data = await response.json();
            return data.results && data.results[0] ? data.results[0] : null;
        } catch (error) {
            console.error('Reverse geocoding error:', error);
            return null;
        }
    }

    toggleUnits() {
        this.isMetric = !this.isMetric;
        const unitBtn = document.getElementById('unitToggle');
        if (unitBtn) {
            unitBtn.textContent = this.isMetric ? '°C' : '°F';
        }
        
        if (this.currentWeatherData) {
            this.displayWeatherData(
                this.currentWeatherData.data, 
                this.currentWeatherData.cityName, 
                this.currentWeatherData.countryCode,
                this.currentWeatherData.latitude,
                this.currentWeatherData.longitude
            );
        }
    }

    async refreshWeather() {
        if (!this.currentWeatherData) return;
        
        const refreshBtn = document.getElementById('refreshBtn');
        const refreshIcon = refreshBtn?.querySelector('.refresh-icon');
        
        if (refreshIcon) {
            refreshIcon.style.animation = 'spin 1s ease-in-out';
        }
        
        // Clear cache for current location
        const cacheKey = `${this.currentWeatherData.latitude},${this.currentWeatherData.longitude}`;
        this.weatherCache.delete(cacheKey);
        
        // Reload weather data
        await this.loadWeatherForCity(
            this.currentWeatherData.cityName,
            this.currentWeatherData.latitude,
            this.currentWeatherData.longitude,
            this.currentWeatherData.countryCode
        );
        
        setTimeout(() => {
            if (refreshIcon) {
                refreshIcon.style.animation = '';
            }
        }, 1000);
    }

    retryLastAction() {
        if (!this.lastAction) {
            // Load default city if no last action
            const defaultCity = this.defaultCities[0];
            this.loadWeatherForCity(defaultCity.name, defaultCity.latitude, defaultCity.longitude, defaultCity.country);
            return;
        }

        if (this.lastAction.type === 'search') {
            this.performSearch(this.lastAction.query);
        } else if (this.lastAction.type === 'loadWeather') {
            this.loadWeatherForCity(
                this.lastAction.cityName,
                this.lastAction.latitude,
                this.lastAction.longitude,
                this.lastAction.countryCode
            );
        }
    }

    // Utility methods
    formatTemperature(temp) {
        if (!this.isMetric) {
            temp = (temp * 9/5) + 32;
        }
        return Math.round(temp) + (this.isMetric ? '°C' : '°F');
    }

    formatWindSpeed(speed) {
        if (!this.isMetric) {
            speed = speed * 0.621371; // Convert km/h to mph
        }
        return Math.round(speed) + (this.isMetric ? ' km/h' : ' mph');
    }

    formatTime(dateTimeString) {
        const date = new Date(dateTimeString);
        return date.toLocaleTimeString('en-US', { 
            hour: '2-digit', 
            minute: '2-digit', 
            hour12: false 
        });
    }

    getWindDirection(degrees) {
        const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
        const index = Math.round(degrees / 22.5) % 16;
        return directions[index];
    }

    calculateFeelsLike(temp, humidity, windSpeed) {
        // Simplified feels like calculation
        if (temp >= 27) {
            // Heat index for warm weather
            const hi = temp + (0.33 * humidity) - (0.70 * windSpeed) - 4;
            return hi;
        } else if (temp <= 10) {
            // Wind chill for cold weather
            const wc = 13.12 + (0.6215 * temp) - (11.37 * Math.pow(windSpeed, 0.16)) + (0.3965 * temp * Math.pow(windSpeed, 0.16));
            return wc;
        }
        return temp;
    }

    getCountryName(countryCode) {
        const countries = {
            'US': 'United States', 'GB': 'United Kingdom', 'FR': 'France',
            'DE': 'Germany', 'JP': 'Japan', 'AU': 'Australia',
            'CA': 'Canada', 'IN': 'India', 'CN': 'China',
            'BR': 'Brazil', 'IT': 'Italy', 'ES': 'Spain',
            'RU': 'Russia', 'MX': 'Mexico', 'KR': 'South Korea'
        };
        return countries[countryCode] || countryCode;
    }

    updateWeatherBackground(backgroundType) {
        const body = document.body;
        
        // Remove all background classes
        const bgClasses = ['sunny-bg', 'partly-cloudy-bg', 'cloudy-bg', 'rainy-bg', 'drizzle-bg', 'snowy-bg', 'stormy-bg', 'foggy-bg', 'freezing-bg', 'showers-bg'];
        body.classList.remove(...bgClasses);
        
        // Add new background class
        body.classList.add(`${backgroundType}-bg`);
    }

    createParticles(weatherType) {
        const container = document.getElementById('particles-container');
        if (!container) return;
        
        container.innerHTML = '';

        const particleConfigs = {
            sunny: { count: 8, emoji: '✨', className: 'sun-particle' },
            rainy: { count: 15, emoji: '💧', className: 'rain-particle' },
            drizzle: { count: 10, emoji: '💧', className: 'rain-particle' },
            cloudy: { count: 6, emoji: '☁️', className: 'cloud-particle' },
            'partly-cloudy': { count: 10, emoji: ['✨', '☁️'], className: 'mixed-particle' },
            snowy: { count: 12, emoji: '❄️', className: 'snow-particle' },
            stormy: { count: 8, emoji: '⚡', className: 'storm-particle' },
            foggy: { count: 15, emoji: '🌫️', className: 'fog-particle' },
            freezing: { count: 10, emoji: '🧊', className: 'ice-particle' },
            showers: { count: 12, emoji: '💧', className: 'rain-particle' }
        };

        const config = particleConfigs[weatherType] || particleConfigs['partly-cloudy'];
        
        for (let i = 0; i < config.count; i++) {
            const particle = document.createElement('div');
            particle.className = `particle ${config.className}`;
            
            const emoji = Array.isArray(config.emoji) 
                ? config.emoji[Math.floor(Math.random() * config.emoji.length)]
                : config.emoji;
            
            particle.textContent = emoji;
            particle.style.left = Math.random() * 100 + '%';
            particle.style.top = Math.random() * 100 + '%';
            particle.style.animationDelay = Math.random() * 6 + 's';
            particle.style.animationDuration = (3 + Math.random() * 4) + 's';
            
            container.appendChild(particle);
        }
    }

    // Recent searches management
    loadRecentSearches() {
        // Don't use localStorage as per instructions
        return [];
    }

    saveRecentSearches() {
        // Don't use localStorage as per instructions
    }

    addToRecentSearches(query) {
        const exists = this.recentSearches.findIndex(search => 
            search.toLowerCase() === query.toLowerCase()
        );
        
        if (exists !== -1) {
            this.recentSearches.splice(exists, 1);
        }
        
        this.recentSearches.unshift(query);
        
        if (this.recentSearches.length > 5) {
            this.recentSearches = this.recentSearches.slice(0, 5);
        }
        
        this.updateRecentSearchesDisplay();
    }

    updateRecentSearchesDisplay() {
        const container = document.getElementById('recentSearches');
        if (!container) return;
        
        const citiesContainer = container.querySelector('.recent-cities');
        
        if (this.recentSearches.length > 0 && citiesContainer) {
            citiesContainer.innerHTML = this.recentSearches.map(search => 
                `<span class="recent-city" data-search="${search}">${search}</span>`
            ).join('');
            
            citiesContainer.querySelectorAll('.recent-city').forEach(item => {
                item.addEventListener('click', () => {
                    // Clear search input and perform search
                    const searchInput = document.getElementById('searchInput');
                    if (searchInput) {
                        searchInput.value = '';
                    }
                    this.performSearch(item.dataset.search);
                });
            });
            
            container.classList.remove('hidden');
        } else if (container) {
            container.classList.add('hidden');
        }
    }

    // UI state management
    showLoading() {
        this.toggleElements(['loadingState'], ['weatherContent', 'errorState']);
    }

    hideLoading() {
        this.toggleElements([], ['loadingState']);
    }

    showWeatherContent() {
        this.toggleElements(['weatherContent'], ['loadingState', 'errorState']);
    }

    showError(message, title = 'Error') {
        const errorMessageEl = document.getElementById('errorMessage');
        const errorTitleEl = document.getElementById('errorTitle');
        
        if (errorMessageEl) errorMessageEl.textContent = message;
        if (errorTitleEl) errorTitleEl.textContent = title;
        
        this.toggleElements(['errorState'], ['weatherContent', 'loadingState']);
    }

    hideError() {
        this.toggleElements([], ['errorState']);
    }

    toggleElements(show = [], hide = []) {
        show.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.classList.remove('hidden');
        });
        
        hide.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.classList.add('hidden');
        });
    }

    updateElementText(id, text) {
        const element = document.getElementById(id);
        if (element) {
            element.textContent = text;
        }
    }
}

// Initialize the weather app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new WeatherApp();
    
    // Add interactive effects
    const addInteractiveEffects = () => {
        // Add hover effects to cards
        const cards = document.querySelectorAll('.card');
        cards.forEach(card => {
            card.addEventListener('mouseenter', () => {
                card.style.transform = 'translateY(-5px)';
            });
            
            card.addEventListener('mouseleave', () => {
                card.style.transform = 'translateY(0)';
            });
        });

        // Add click ripple effect to buttons
        const buttons = document.querySelectorAll('.btn');
        buttons.forEach(button => {
            button.addEventListener('click', function(e) {
                const ripple = document.createElement('span');
                const rect = this.getBoundingClientRect();
                const size = Math.max(rect.width, rect.height);
                const x = e.clientX - rect.left - size / 2;
                const y = e.clientY - rect.top - size / 2;
                
                ripple.style.cssText = `
                    position: absolute;
                    border-radius: 50%;
                    background: rgba(255, 255, 255, 0.3);
                    transform: scale(0);
                    animation: ripple 0.6s ease-out;
                    left: ${x}px;
                    top: ${y}px;
                    width: ${size}px;
                    height: ${size}px;
                    pointer-events: none;
                `;
                
                this.style.position = 'relative';
                this.style.overflow = 'hidden';
                this.appendChild(ripple);
                
                setTimeout(() => ripple.remove(), 600);
            });
        });
    };

    // Add ripple animation styles
    const style = document.createElement('style');
    style.textContent = `
        @keyframes ripple {
            0% { transform: scale(0); opacity: 1; }
            100% { transform: scale(1); opacity: 0; }
        }
    `;
    document.head.appendChild(style);
    
    // Initialize interactive effects
    addInteractiveEffects();
});