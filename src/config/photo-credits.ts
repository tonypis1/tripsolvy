// Licensed city photographs used on the landing page (files in
// public/images/cities, resized to 1600 px wide from Wikimedia Commons).
// They show the launch cities only: never users, customers or partners.
// The footer prints one credit line plus this list.

export type CityPhotoId =
  "rome" | "paris" | "lisbon" | "amsterdam" | "barcelona";

export type PhotoCredit = {
  id: CityPhotoId;
  src: string;
  width: number;
  height: number;
  author: string;
  licence: string;
  licenceUrl: string;
  sourceUrl: string;
};

export const PHOTO_CREDITS: Record<CityPhotoId, PhotoCredit> = {
  rome: {
    id: "rome",
    src: "/images/cities/rome.jpg",
    width: 1600,
    height: 805,
    author: "Jebulon",
    licence: "CC0 1.0",
    licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Sant%27Angelo_bridge,_dusk,_Rome,_Italy.jpg",
  },
  lisbon: {
    id: "lisbon",
    src: "/images/cities/lisbon.jpg",
    width: 1600,
    height: 1200,
    author: "TeWeBs",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Lisbon_Alfama_Night.JPG",
  },
  barcelona: {
    id: "barcelona",
    src: "/images/cities/barcelona.jpg",
    width: 1600,
    height: 952,
    author: "Mummelgrummel",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Barcelona_-_Nacht_-_Placa_Reial_004.jpg",
  },
  paris: {
    id: "paris",
    src: "/images/cities/paris.jpg",
    width: 1600,
    height: 1067,
    author: "salomon10 from Germany",
    licence: "CC BY 2.0",
    licenceUrl: "https://creativecommons.org/licenses/by/2.0/",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Blue_hour_in_Paris_(27212135337).jpg",
  },
  amsterdam: {
    id: "amsterdam",
    src: "/images/cities/amsterdam.jpg",
    width: 1600,
    height: 1280,
    author: "Basile Morin",
    licence: "CC BY-SA 4.0",
    licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    sourceUrl:
      "https://commons.wikimedia.org/wiki/File:Water_reflection_of_canal_houses_at_blue_hour_in_Damrak_Amsterdam_the_Netherlands.jpg",
  },
};
