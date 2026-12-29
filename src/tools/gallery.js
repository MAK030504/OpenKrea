import { photos } from "../photos.js";
// The search words are not shown. They let people find a picture by what is in it.
export const examples = [
  ["Dye valley", "landscape mountains cloth color"],
  ["Floating studio", "landscape lake house water"],
  ["Paper flowers", "fashion portrait flowers red"],
  ["Koi crossing", "city street fish umbrellas rain"],
  ["Kite road", "landscape desert road bicycle"],
  ["Indigo profile", "portrait profile braids hands"],
  ["Silk shore", "landscape beach fabric dusk"],
  ["Lantern camp", "landscape mountains night stars camping"],
  ["Blank sheet", "mockup blank paper desk"],
  ["Type desk", "desk workspace vintage lamp"],
  ["Poppy suit", "fashion portrait suit red"],
  ["Whale class", "interior museum drawing people"],
  ["Cobalt face", "portrait face blue paint"],
  ["Paper dress", "fashion city white birds"],
  ["Red boot", "product shoe red"],
  ["Tea terraces", "landscape hills green fog"],
].map(([title, words], i) => ({
  title,
  words,
  id: "sample-" + i,
  src: photos[i],
}));
