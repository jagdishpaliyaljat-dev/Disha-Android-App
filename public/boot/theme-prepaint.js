try {
  const stored = localStorage.getItem('economic_survey_settings_v2');
  if (stored) {
    const s = JSON.parse(stored);
    if (s && s.darkMode) {
      document.documentElement.classList.add('dark');
      if (s.amoledBlack) {
        document.documentElement.classList.add('amoled-black');
      }
    }
  }
} catch (e) {}
