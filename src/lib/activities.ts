// An emoji for each activity. Standard Unicode emoji, free to use; each device draws them in its own style.
const EMOJI: Record<string, string> = {
  "Walk": "🚶",
  "Exercise": "🏋️",
  "Sleep": "😴",
  "Chill": "🛋️",
  "Run": "🏃",
  "Sports": "🏀",
  "TV": "📺",
  "Movies": "🎬",
  "Be Creative": "💡",
  "Art": "🎨",
  "Chat": "💬",
  "Design/Fashion": "👗",
  "Hike": "🥾",
  "Music": "🎵",
  "Video Games": "🎮",
  "Read": "📖",
  "Learn": "🧠",
  "Work": "💼",
  "Stretch": "🤸",
  "Have Fun": "🎉",
  "Dance": "💃",
  "Meditate": "🧘",
  "Destress": "😌",
  "Outdoors": "🌲",
  "Pain Relief": "🩹",
  "Recovery": "🛁",
  "Yoga": "🧘‍♀️",
  "Play": "🎲",
  "Stargazing": "🌌",
  "Cloudgazing": "☁️",
};

export const activityEmoji = (name: string) => EMOJI[name] ?? "";

/** "🎵 Music", or just the name when there's no emoji. */
export const activityLabel = (name: string) => {
  const e = activityEmoji(name);
  return e ? `${e} ${name}` : name;
};
