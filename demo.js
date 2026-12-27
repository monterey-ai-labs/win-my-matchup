// A made-up league, so people can look around before connecting their own.
// The players, projections and scores are ESPN’s, from the Saturday night of week 16, 2026.
const frozen = Date.UTC(2026, 11, 27, 1, 55)

// Each player is [ESPN id, name, position, NFL team, projection, score so far, lineup slot].
const teams = [
  { name: 'Turf Toes', wins: 9, points: 1593, players: [
    [3052587, "Baker Mayfield", 1, 27, 15.7, null, 0],
    [4241416, "Chuba Hubbard", 2, 29, 16.3, null, 2],
    [4685702, "Quinshon Judkins", 2, 5, 10.4, null, 2],
    [4262921, "Justin Jefferson", 3, 16, 12.5, 2.4, 4],
    [4429205, "Jordan Addison", 3, 16, 7.3, 0.6, 4],
    [3040151, "George Kittle", 4, 25, 8.5, null, 6],
    [-16023, "Steelers D/ST", 16, 23, 4.9, null, 16],
    [3124679, "Jason Sanders", 5, 20, 13.4, null, 17],
    [3915416, "DJ Moore", 3, 2, 8.7, 11, 23],
    [3117251, "Christian McCaffrey", 2, 25, 14.9, null, 20],
    [4595348, "Malik Nabers", 3, 19, 9.3, null, 20],
    [4430737, "Kyren Williams", 2, 14, 6.5, 4.6, 20],
    [4883647, "Elic Ayomanor", 3, 10, 8.2, null, 20],
    [2577417, "Dak Prescott", 1, 6, 18, null, 20],
  ] },
  { name: 'The Waiver Wires', wins: 10, points: 1677, players: [
    [4360310, "Trevor Lawrence", 1, 30, 19.4, null, 0],
    [4567048, "Kenneth Walker III", 2, 12, 16.2, null, 2],
    [4047365, "Josh Jacobs", 2, 9, 13.1, 3.6, 2],
    [4429615, "Zay Flowers", 3, 33, 8.7, null, 4],
    [4832800, "Denzel Boston", 3, 5, 7.9, null, 4],
    [3116164, "Mike Gesicki", 4, 4, 4.2, 7.1, 6],
    [-16015, "Dolphins D/ST", 16, 15, 9.4, null, 16],
    [4686361, "Cam Little", 5, 30, 11.9, null, 17],
    [4432708, "Marvin Harrison Jr.", 3, 34, 6.1, 12.6, 23],
    [4241474, "Brian Robinson Jr.", 2, 1, 12.3, null, 20],
    [4567750, "Emeka Egbuka", 3, 27, 6.3, null, 20],
    [4427366, "Breece Hall", 2, 20, 10.7, null, 20],
    [4686422, "Xavier Hutchinson", 3, 34, 6.5, 0.5, 20],
    [3915511, "Joe Burrow", 1, 4, 19.2, 21.5, 20],
  ] },
  { name: 'Punt Intended', wins: 8, points: 1591, players: [
    [4837248, "Fernando Mendoza", 1, 13, 21.2, null, 0],
    [4890973, "Ashton Jeanty", 2, 13, 14.5, null, 2],
    [4882093, "Bhayshul Tuten", 2, 30, 15.9, null, 2],
    [4426388, "Jameson Williams", 3, 8, 9.2, null, 4],
    [4685472, "Tetairoa McMillan", 3, 29, 9.6, null, 4],
    [4430027, "Sam LaPorta", 4, 8, 6.2, null, 6],
    [-16016, "Vikings D/ST", 16, 16, 4.9, 3.5, 16],
    [4571557, "Spencer Shrader", 5, 11, 10.3, 4.1, 17],
    [4701936, "Matthew Golden", 3, 9, 11.5, 12.5, 23],
    [3042519, "Aaron Jones Sr.", 2, 16, 8.1, 5.6, 20],
    [4047650, "DK Metcalf", 3, 23, 7.5, null, 20],
    [4696981, "Cam Skattebo", 2, 19, 8.9, null, 20],
    [4426354, "George Pickens", 3, 6, 9.4, null, 20],
    [4432577, "C.J. Stroud", 1, 34, 17.4, 14.1, 20],
  ] },
  { name: 'Hail Marys', wins: 7, points: 1500, players: [
    [4429084, "Anthony Richardson Sr.", 1, 11, 17.6, 16.4, 0],
    [4379399, "James Cook III", 2, 2, 14.7, 9.6, 2],
    [4702555, "Jonah Coleman", 2, 7, 13, 5.2, 2],
    [4362628, "Ja'Marr Chase", 3, 4, 12.8, 9, 4],
    [4241478, "DeVonta Smith", 3, 21, 9.8, 4.4, 4],
    [4361050, "Isaiah Likely", 4, 19, 8.4, null, 6],
    [-16008, "Lions D/ST", 16, 8, 5.6, null, 16],
    [17427, "Cairo Santos", 5, 3, 10.1, 3, 17],
    [4374302, "Amon-Ra St. Brown", 3, 8, 11.6, null, 23],
    [3043078, "Derrick Henry", 2, 33, 13, null, 20],
    [15818, "Keenan Allen", 3, 25, 7, null, 20],
    [4870808, "Jeremiyah Love", 2, 22, 6.9, null, 20],
    [4682648, "Malachi Fields", 3, 19, 5.6, null, 20],
    [4036378, "Jordan Love", 1, 9, 17.8, 15.2, 20],
  ] },
  { name: 'Garbage Time', wins: 6, points: 1620, players: [
    [4361741, "Brock Purdy", 1, 25, 19.2, null, 0],
    [4429795, "Jahmyr Gibbs", 2, 8, 22.2, null, 2],
    [4259545, "D'Andre Swift", 2, 3, 12.8, 20, 2],
    [4241389, "CeeDee Lamb", 3, 6, 12.6, null, 4],
    [4870653, "KC Concepcion", 3, 5, 6.4, null, 4],
    [4432665, "Brock Bowers", 4, 13, 11.4, null, 6],
    [-16034, "Texans D/ST", 16, 34, 5, 6.5, 16],
    [4567104, "Will Reichard", 5, 16, 9.8, 1, 17],
    [4248528, "Christian Watson", 3, 9, 10.7, 6.1, 23],
    [4608686, "Kyle Monangai", 2, 3, 10.1, 6.3, 20],
    [4600981, "Pat Bryant", 3, 7, 8, 17.1, 20],
    [4568490, "RJ Harvey", 2, 7, 8, 8.2, 20],
    [4431299, "Rome Odunze", 3, 3, 8.5, 7.6, 20],
    [14880, "Kirk Cousins", 1, 16, 14.5, 8.4, 20],
  ] },
  { name: 'Couch Coordinators', wins: 8, points: 1609, players: [
    [4431611, "Caleb Williams", 1, 3, 19.7, 7.4, 0],
    [4685382, "Omarion Hampton", 2, 24, 13.1, null, 2],
    [4361579, "Javonte Williams", 2, 6, 13.6, null, 2],
    [4430878, "Jaxon Smith-Njigba", 3, 26, 13.3, 18.2, 4],
    [3916433, "Jakobi Meyers", 3, 30, 7.4, null, 4],
    [4361307, "Trey McBride", 4, 22, 8.9, null, 6],
    [-16027, "Buccaneers D/ST", 16, 27, 5.6, null, 16],
    [3150744, "Chase McLaughlin", 5, 27, 8.3, null, 17],
    [4429096, "Blake Corum", 2, 14, 14.4, 12.5, 23],
    [4239996, "Travis Etienne Jr.", 2, 18, 12.7, null, 20],
    [4428331, "Rashee Rice", 3, 12, 4.9, null, 20],
    [3068267, "Austin Ekeler", 2, 28, 4.5, 0.5, 20],
    [4870795, "Makai Lemon", 3, 21, 3.6, 3.4, 20],
    [3046779, "Jared Goff", 1, 8, 17.5, null, 20],
  ] },
  { name: 'Two Minute Drill', wins: 5, points: 1573, players: [
    [4688380, "Cam Ward", 1, 10, 20.8, null, 0],
    [4430871, "Sean Tucker", 2, 27, 16.5, null, 2],
    [4887558, "Emanuel Wilson", 2, 26, 11.8, 11.9, 2],
    [4258173, "Nico Collins", 3, 34, 8.2, 1.3, 4],
    [4685278, "Luther Burden III", 3, 3, 8.6, 2.2, 4],
    [4723086, "Colston Loveland", 4, 3, 6.1, 2.2, 6],
    [-16018, "Saints D/ST", 16, 18, 6.4, null, 16],
    [17372, "Chris Boswell", 5, 23, 10.3, null, 17],
    [4569173, "Rhamondre Stevenson", 2, 17, 13, null, 23],
    [4569987, "Jaylen Warren", 2, 23, 11.8, null, 20],
    [4612826, "Ladd McConkey", 3, 24, 8.4, null, 20],
    [4685247, "Braelon Allen", 2, 20, 9.8, null, 20],
    [4427095, "DeMario Douglas", 3, 17, 4.6, null, 20],
    [4685720, "Bryce Young", 1, 29, 15.1, null, 20],
  ] },
  { name: 'Fourth and Fries', wins: 7, points: 1572, players: [
    [3918298, "Josh Allen", 1, 2, 20.8, 26.1, 0],
    [3916148, "Tony Pollard", 2, 10, 18.7, null, 2],
    [4242335, "Jonathan Taylor", 2, 11, 14.5, 12.5, 2],
    [4432620, "Parker Washington", 3, 30, 11.8, null, 4],
    [4569618, "Garrett Wilson", 3, 20, 8.4, null, 4],
    [15847, "Travis Kelce", 4, 12, 7.2, null, 6],
    [-16003, "Bears D/ST", 16, 3, 3.7, 6, 16],
    [3124084, "Joey Slye", 5, 10, 9.5, null, 17],
    [4429059, "Woody Marks", 2, 34, 10, 7.9, 23],
    [4711533, "Ollie Gordon II", 2, 15, 11.6, null, 20],
    [4361370, "Chris Olave", 3, 18, 10.4, null, 20],
    [4360569, "Jordan Mason", 2, 16, 7.2, 2.3, 20],
    [2976212, "Stefon Diggs", 3, 28, 5.8, 0.7, 20],
    [3139477, "Patrick Mahomes", 1, 12, 15, null, 20],
  ] },
]

// Made-up scores for weeks 1 to 15, one row for each team. They add up to the
// records and points above.
const season = [
  [116.6, 116, 114.9, 122.4, 122.1, 114.9, 126.1, 80.1, 64.4, 72.7, 93.8, 134.7, 113.6, 93.7, 107],
  [129.4, 104.3, 90.7, 104.9, 108.4, 118.9, 100.5, 113.9, 119.3, 104.1, 114.1, 122.1, 142.7, 73.7, 130],
  [102, 107.3, 84.6, 107.4, 113.8, 97.1, 76.2, 83.5, 132.6, 98.8, 114.2, 112.4, 119.1, 105.2, 136.8],
  [141.3, 125.6, 94.9, 90.1, 100.7, 94.1, 117.6, 91.7, 118.3, 60.4, 62.2, 87.5, 113.9, 104.8, 96.9],
  [105.7, 80.6, 129.5, 123.4, 105.9, 115.4, 101.8, 86.7, 115.8, 131.5, 141, 113.5, 84.1, 67.3, 117.8],
  [127.8, 108, 103.7, 86.5, 115.8, 123.8, 123.4, 101.5, 97.8, 97.4, 109.4, 104.1, 88.5, 101.4, 119.9],
  [136.9, 123.5, 126, 132.2, 113.3, 97.7, 104.5, 121.7, 84.4, 110.2, 95.6, 59.3, 105.7, 71.9, 90.1],
  [136.5, 98.8, 131, 128.1, 92, 98.7, 97.1, 76.8, 92.4, 127.8, 103.1, 104.4, 102.4, 92.1, 90.8],
]

// Who met whom: everyone plays everyone, then around again.
const round = (week) => {
  const others = [1, 2, 3, 4, 5, 6, 7].map((_, i, all) => all[(i + week - 1) % 7])
  return [[0, others[0]], [others[1], others[6]], [others[2], others[5]], [others[3], others[4]]]
}
const earlier = Array.from({ length: 15 }, (_, i) => i + 1).flatMap((week) =>
  round(week).map((pair) => {
    const [home, away] = pair.map((t) => ({ teamId: t + 1, totalPoints: season[t][week - 1] }))
    return { matchupPeriodId: week, home, away }
  }),
)

// ESPN’s standard scoring: [stat, points, points for defenses if different].
const scoringItems = [
  [3, 0.04],
  [4, 4],
  [19, 2],
  [20, -2],
  [24, 0.1],
  [25, 6],
  [26, 2],
  [42, 0.1],
  [43, 6],
  [44, 2],
  [63, 6],
  [72, -2],
  [77, 4],
  [80, 3],
  [85, -1],
  [86, 1],
  [89, 0, {16:5}],
  [90, 0, {16:4}],
  [91, 0, {16:3}],
  [92, 0, {16:1}],
  [93, 6, {16:6}],
  [95, 0, {16:2}],
  [96, 0, {16:2}],
  [97, 0, {16:2}],
  [98, 0, {16:2}],
  [99, 0, {16:1}],
  [101, 6, {16:6}],
  [102, 6, {16:6}],
  [103, 6, {16:6}],
  [104, 6, {16:6}],
  [123, 0, {16:-1}],
  [124, 0, {16:-3}],
  [125, 0, {16:-5}],
  [128, 0, {16:5}],
  [129, 0, {16:3}],
  [130, 0, {16:2}],
  [132, 0, {16:-1}],
  [133, 0, {16:-3}],
  [134, 0, {16:-5}],
  [135, 0, {16:-6}],
  [136, 0, {16:-7}],
  [198, 5],
  [201, 6],
  [206, 2, {16:2}],
  [209, 1, {16:1}],
].map(([statId, points, pointsOverrides]) => ({ statId, points, pointsOverrides }))

function toEspn(team, index) {
  const entries = team.players.map(([id, fullName, defaultPositionId, proTeamId, projected, actual, lineupSlotId]) => {
    const own = { 1: [0], 2: [2, 23], 3: [4, 23], 4: [6, 23], 5: [17], 16: [16] }[defaultPositionId]
    const stat = (statSourceId, appliedTotal) => ({ scoringPeriodId: 16, statSourceId, statSplitTypeId: 1, appliedTotal })
    const stats = [stat(1, projected), ...(actual === null ? [] : [stat(0, actual)])]
    return { lineupSlotId, playerPoolEntry: { player: { id, fullName, defaultPositionId, proTeamId, eligibleSlots: [...own, 20, 21], stats } } }
  })
  return { teamId: index + 1, rosterForCurrentScoringPeriod: { entries } }
}

// The same shape ESPN sends, so the sample goes through the same code as a real league.
export const demo = {
  now: frozen,
  team: 1,
  data: {
    seasonId: 2026,
    scoringPeriodId: 16,
    status: { currentMatchupPeriod: 16 },
    settings: {
      name: 'Sample league',
      scoringSettings: { scoringType: 'H2H_POINTS', scoringItems },
      rosterSettings: { lineupSlotCounts: { 0: 1, 2: 2, 4: 2, 6: 1, 23: 1, 16: 1, 17: 1, 20: 5, 21: 1 } },
      scheduleSettings: { matchupPeriodCount: 15, matchupPeriods: { 16: [16] } },
    },
    teams: teams.map((t, i) => ({ id: i + 1, name: t.name, points: t.points, record: { overall: { wins: t.wins, losses: 15 - t.wins, ties: 0 } } })),
    schedule: [...earlier, ...[0, 2, 4, 6].map((i) => ({ matchupPeriodId: 16, home: toEspn(teams[i], i), away: toEspn(teams[i + 1], i + 1) }))],
  },
}
