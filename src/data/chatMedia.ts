/** Emoji grid and curated reaction GIFs for the Inbox composer. */
export const EMOJI_CHOICES = [
  '😀', '😄', '😁', '😆', '😅', '😂', '🤣', '🙂',
  '😉', '😊', '😍', '🥰', '😘', '😎', '🤩', '🥳',
  '😴', '😜', '🤔', '🤨', '😐', '😑', '🙃', '😏',
  '😢', '😭', '😤', '😡', '😱', '😳', '🥺', '🤯',
  '👍', '👎', '👏', '🙌', '💪', '🙏', '✌️', '🤝',
  '🔥', '💯', '✨', '🎉', '🎮', '🎧', '💜', '❤️',
  '💀', '🤡', '👀', '🚀', '⚡', '🌟', '🍕', '☕',
];

const gif = (id: string, tags: string[], name: string) => ({
  id,
  name,
  tags,
  url: `https://media.giphy.com/media/${id}/giphy.gif`,
});

/** Direct Giphy files, checked to return an animated GIF. */
export const REACTION_GIFS = [
  gif('3o7aCSPqXE5C6T8tBC', ['thumbs', 'up', 'yes', 'gg'], 'Thumbs up'),
  gif('l0MYt5jPR6QX5pnqM', ['clap', 'applause', 'nice'], 'Applause'),
  gif('26BRv0ThflsHCqDrG', ['laugh', 'lol', 'funny'], 'Laughing'),
  gif('3oEjI6SIIHBdRxXI40', ['love', 'heart', 'aww'], 'Love'),
  gif('3o7abKhOpu0NwenH3O', ['mind', 'blown', 'wow'], 'Mind blown'),
  gif('xT0xeJpnrWC4XWblEk', ['shrug', 'idk', 'meh'], 'Shrug'),
  gif('13CoXDiaCcCoyk', ['party', 'celebrate', 'win'], 'Party'),
  gif('3o7aD2saalBwwftBIY', ['shock', 'surprise', 'omg'], 'Shock'),
  gif('l0HlvtIPzPdt2usKs', ['facepalm', 'fail', 'oops'], 'Facepalm'),
  gif('3o7TKtnuHOHHUjR38Y', ['sad', 'cry', 'no'], 'Sad'),
  gif('26tPplGWjN0xLybiU', ['dance', 'happy', 'hype'], 'Dance'),
  gif('3o7btPCcdNniyf0ArS', ['ok', 'sure', 'deal'], 'Okay'),
  gif('l3q2K5jinAlChoCLS', ['wave', 'hello', 'hi'], 'Hello'),
];
