// All doodles and emoji supported by nebbiaChars.ts, in a single lazy import.
import {
  Heart, Star, Moon, Sun, Music, Music2, Flower, Flower2, Sparkles,
  Cloud, CloudRain, Umbrella, Cat, Smile, Snowflake, Leaf, Feather,
} from 'lucide-react';

const icons = {
  Heart, Star, Moon, Sun, Music, Music2, Flower, Flower2, Sparkles,
  Cloud, CloudRain, Umbrella, Cat, Smile, Snowflake, Leaf, Feather,
};
export default Object.fromEntries(Object.entries(icons).map(([name, icon]) => [
  name.replace(/([a-z])([A-Z0-9])/g, '$1-$2').toLowerCase(),
  async () => ({ default: icon }),
]));
