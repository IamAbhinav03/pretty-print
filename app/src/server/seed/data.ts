/** Words for the demo data. Emails use the reserved .test domain, so none is real. */

export const DEMO_ADMINS = ["Aarav Mehta", "Kavya Iyer"];

export const DEMO_MEMBERS = [
  "Riya Sharma",
  "Kabir Singh",
  "Ananya Rao",
  "Dev Patel",
  "Meera Nair",
  "Arjun Kapoor",
  "Sara Thomas",
  "Ishaan Gupta",
  "Zoya Khan",
  "Nikhil Verma",
  "Tara Menon",
  "Rohan Das",
  "Leah Fernandes",
  "Vikram Joshi",
];

export const emailOf = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@makerspace.test`;

/** Jobs made of several parts. */
export const PROJECTS: Array<{ title: string; note: string; models: string[] }> = [
  { title: "Robot arm kit", note: "For the robotics club build night. The gears need to mesh, so please keep them accurate.", models: ["gear", "bracket", "bolt", "gear"] },
  { title: "Desk organiser set", note: "", models: ["box", "lid", "clip"] },
  { title: "Hackathon enclosure", note: "Electronics go inside, so the lid has to fit snugly.", models: ["box", "lid"] },
  { title: "Physics lab mounts", note: "For the optics bench in Lab 2.", models: ["bracket", "clip", "bolt"] },
  { title: "Board game pieces", note: "Painting them afterwards, so any colour is fine if mine is out.", models: ["cube", "octopus", "rocket", "keychain"] },
  { title: "Stage props", note: "Theatre society, show is next Thursday.", models: ["vase", "rocket"] },
  { title: "Drone frame spares", note: "PETG please, the PLA ones snapped.", models: ["bracket", "clip", "gear"] },
  { title: "Club fair giveaways", note: "As many as you can fit on a plate!", models: ["keychain", "octopus"] },
  { title: "Thesis prototype", note: "Version 4. The stand angle changed since last time.", models: ["stand", "bracket", "bolt", "clip", "cube"] },
  { title: "Cable management kit", note: "", models: ["clip", "spool", "hook"] },
];

export const NOTES = [
  "",
  "",
  "",
  "Needs to be sturdy, it will hold a 2 kg motor.",
  "For the club fair on Friday!",
  "Prefer a matte finish if you can.",
  "Print with supports please, the overhang is steep.",
  "No rush, whenever there is a free printer.",
  "It's a gift, so neat top surfaces would be lovely.",
  "Second try: the first one warped at the corners.",
  "Can it be a bit thicker? I left the walls at 2 mm.",
  "For my design studio crit on Monday.",
];

/** Why an admin could not print a whole job, as its owner reads it. */
export const REJECT_REMARKS = [
  "The walls are 0.4 mm thick, too thin to print. At 1.2 mm or more it would work as a new print.",
  "It is 400 mm long, longer than either bed. Split into two parts it would fit.",
  "The file is in inches, not mm, so it would come out tiny. Scaled by 25.4 it would be right.",
  "Two of the parts are fused into one shell, so they cannot be printed apart.",
  "There is no flat side for it to sit on, and we could not tell which way up you want it.",
];

/** Part file names people give their uploads, per model. */
export const FILE_NAMES: Record<string, string[]> = {
  cube: ["calibration-cube.stl", "cube_20mm.stl", "dice_blank.stl"],
  spool: ["cable-spool.stl", "bobbin_v2.stl"],
  gear: ["spur-gear-18t.stl", "drive_gear.stl", "gear_final_FINAL.stl"],
  hook: ["wall-hook.stl", "headphone_hook.stl"],
  bracket: ["shelf-bracket.stl", "motor_mount_v3.stl", "corner-brace.stl"],
  vase: ["desk-vase.stl", "spiral_vase.stl"],
  stand: ["phone-stand_v3.stl", "tablet_stand.stl"],
  keychain: ["heart-keychain.stl", "club_keychain.stl"],
  box: ["parts-box.stl", "enclosure_base.stl"],
  lid: ["parts-box-lid.stl", "enclosure_lid.stl"],
  bolt: ["m10-hex-bolt.stl", "tripod_screw.stl"],
  octopus: ["desk-octopus.stl", "flexi_octopus.stl"],
  rocket: ["model-rocket.stl", "rocket_body.stl"],
  clip: ["cable-clip.stl", "tube_clip.stl"],
  "test-hook": ["coat-hook.stl"],
  "test-bracket": ["l-bracket.stl"],
  "test-prism": ["prism.stl"],
  "test-pedestal": ["display-pedestal.3mf"],
};
