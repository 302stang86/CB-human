# Outer World: Second Earth game profile

Pick "Outer World: Second Earth" in the Characters panel. It holds 22 NPCs (named NPCs, shop NPCs, raiders, Act 1 crew).
Their starting looks are in `OW_LOOKS` (js/studio.js) and the roster list is `OW_ROSTER` (js/games.js). They are starting points:
open one, edit it, and export GLB. Edited characters are saved in the browser, so use Files > Save game file.

Animations: the original nine (Idle, Walk, Run, Jump, Crouch, CrouchWalk, Climb, Hit, Defeated) plus Talk, Interact, PickUp,
SitDown, SitIdle, StandUp, Roll, Push, FistsUp, Jab, Cross, MeleeReady, MeleeSwing, AimIdle, Shoot, Reload, HitHead, Fall.
The added ones play library clips (OW_MOTION_MAP in js/games.js). MeleeSwing uses the sword swing as a stand-in for bat and crowbar swings.
