// New visitors get the story. Anyone who has finished or skipped it goes to the home page. "/?story" always plays it.
try{if(localStorage.getItem('hwi-seen')&&!location.search&&!location.hash)location.replace('/home')}catch{}
