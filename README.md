# Character Studio

Make characters for any of your games and export them as GLB files, which
Godot, Unity (with a glTF importer), Unreal and Blender can read.

![Character Studio](docs/screenshot.png)

## Open it

**Online:** turn on GitHub Pages (Settings > Pages > Deploy from a branch >
`main` > `/ (root)`), then open the address GitHub shows there.

**Offline:** download the repository and double-click `index.html`. It needs a
current browser such as Chrome or Edge. Keep all the folders next to it.

## Use it

The top-right **Characters** panel holds game and character selection, plus
New, Copy, Rename, Delete, and Reset. Click its heading to collapse it while
editing. The editor tabs and their scrollable settings are on the left.

1. Pick a game in the Characters panel, or choose **+ New game**.
2. Pick a character, or press **New**.
3. Use **Body**, **Face** and **Wardrobe** to design it.
4. Use **Pose** to change animations on the timeline. **Movement style** there
   switches walk, run and crouch between the original and new sets.
5. Press **Export GLB**.

The **Game** tab holds what differs between games: bone names, the list of
animations, which ones loop, and model detail.

**More moves:** on the Pose tab, open **Clip settings** on the timeline, choose
one of the 43 library clips and press **Add preset**. Then set **Use this clip
for** to the animation it should replace. The old clip stays in your list but is
not exported.

**Firearms:** Wardrobe > Firearms has a pistol, pump shotgun, carbine and scoped
rifle, holsters and belt pouches. A long gun can be held, or slung across the
chest or back. Each firearm is exported as its own object named Weapon_... so
a game can hide or swap it; untick **Include firearms in the exported model** to
leave them out. Wardrobe > Ready-made outfits has a **Tactical kit**. The older
paintball pieces are under Wardrobe > Paintball (older).

**Fire gear:** Wardrobe > Ready-made outfits > **Firefighter** puts on the turnout
coat and pants, fire helmet, fire boots and air tank. The helmet's shield color,
chin strap and face shield are under the helmet's settings.

**Animal ears** (bunny, floppy bunny, cat) have an inner ear color and a
**Fuzzy texture** switch under the headgear settings.

**Belts** pick a buckle to match their style when the buckle is set to Auto;
choose a buckle by hand to override it.

**Layering switches** are in each item's settings: **Hood up** (hoodie, rain
jacket), **Sleeves rolled up** (long-sleeve tops and jackets), **Necktie**
(button-up shirt, suit jacket) and **Worn backward** (baseball cap). The fire
hood, air mask and radio strap are separate items under Head & face and
Equipment. **Robot chest armor** is its own piece under Armor; robot leg
armor includes foot plates.

**Field Day** is built in. Its settings are locked to what the game accepts.
Characters you already designed in the Field Day editor are not copied over
automatically. There, use Backup > Save file. Here, use Files > Load file.

## Back up your work

Characters are saved in this browser on this computer. The online copy and a
downloaded copy keep separate lists; move work between them with **Files > Save
game file** and **Load file**. Clearing browser data
deletes them, and moving this folder or using another browser starts you with
an empty list. Use **Files > Save game file** often. It holds one game and all
its edited characters, and **Load file** brings it back.

## Workwear, streetwear, and starter faces

Open **Wardrobe → Ready-made outfits** for Construction worker, Street skater,
90s teen - inline, 90s teen - quad, and Punk. Items are also available
individually in the wardrobe. Find both styles of skates under **Footwear**,
the carpenter’s tool belt, skateboard, and wallet chain under **Equipment**,
nose and ear hoops under **Head & face**, and the signet ring under **Hands**.
Wheel color is in the skate details.

Choosing the **Female** body starts with an oval face, a softer chin, and
different cheek, brow, eye, nose, and lip proportions. To use it on an existing
character, choose **Face → Female starter face**. This resets face shaping and
leaves skin tone, hair, outfit, and animations in place.

The skates and skateboard export as skinned gear. The existing movement
clips can preview the outfit; skating-specific movement is a separate step.

## Hair placement and movement

In **Body → Hair**, choose **Side-shaved sweep** and select the character's
left or right side. Use **Length** for a shorter sculpted sweep or longer
layers across the face and shoulder. Set a low, mid, or high fade on the
sweep or **Textured crop with fade**. The crop has a short layered fringe
with a gradual fade above and behind the ears and at the nape. The shortest stubble
uses the character’s own skin shading and leaves the area beside the eyes clear.

Choose **Loose** braid ends for independent sway when walking, backward
flow while running, and a bounce when jumping. **Tucked** keeps the loose
ends close to the neck. Under rigid headgear, the scalp braids are concealed
and the ends remain visible unless the hair is tucked under the headgear.

Pigtails start high, above and slightly behind the ears. In **Body**, use
**Tie position** to choose a lower or rear placement, or tuck the hair under
headgear. Medium hair has shorter face-framing layers and a shoulder-length back.

Preview **Walk**, **Run**, or a jump in **Pose**. Hair follows the timeline
when you play or scrub it. **Export GLB** includes those hair animations for
flowing and tied styles. Re-export an existing model to use the new hair
geometry and motion in a game.

## Expressions (blend shapes)

The **Face** tab starts with **Expressions**: jaw open, smile, frown, mouth wide,
pucker, brows up, brows down, brows angry, blink left, blink right and eyes wide.
Drag a slider or pick a quick look (Talking, Laughing, Panic, Angry, Sad,
Surprised). **Talking preview** moves the jaw so you can check the mouth.

The head has a real mouth inside, with teeth and a tongue, so the mouth can open.
The shapes are built from your face sliders, so they fit every body.
**Export GLB** writes them as blend shapes named `JawOpen`, `MouthSmile`,
`MouthFrown`, `MouthWide`, `MouthPucker`, `BrowUp`, `BrowDown`, `BrowAngry`,
`BlinkLeft`, `BlinkRight` and `EyesWide` on the Skin, Brows, Teeth and Tongue
meshes. The model is exported at rest (all weights 0). A game turns them on:
the Outer Corefall game ships `scripts/face_rig.gd` for this.
Re-export an existing character to get its expressions.

## Godot

Copy `godot/character_studio_import.gd` into the Godot project and set it as the
Import Script of each character. Without it, hair and some painted clothing
show the wrong color and animations play only once. Field Day already does this
itself, so do not use the script there.

## Files

- `index.html`, `css/` - the page
- `js/games.js` - game profiles, character library, saving
- `js/motions.js`, `js/motion-data.js` - the motion library
- `js/studio.js` - the editor, animation and GLB export
- `js/firearms.js` - the firearm models and how they are held
- `js/builder.js`, `js/body-data.js` - the body and clothing
- `js/face.js`, `js/face-data.js` - face expressions, teeth and tongue
- `lib/`, `fonts/` - bundled so it works offline

See `CREDITS.md` before you release a game that uses the rifle
bag or air tank.

## License

The code written for this project is released under the MIT License (see
`LICENSE`). Third-party models, motions, libraries and fonts keep their own
licenses, listed in `CREDITS.md`. The MIT License does not replace them.
