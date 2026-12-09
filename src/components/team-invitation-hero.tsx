import BrandLogo from "@/components/BrandLogo";
import styles from "./team-invitation.module.css";

const sportPhotos = new Set("badminton baseball basketball box-lacrosse cornhole cricket disc-golf esports field-lacrosse football golf gymnastics handball hockey ice-hockey lacrosse pickleball rugby slo-pitch soccer softball swimming table-tennis tennis ultimate-frisbee volleyball".split(" "));

function invitationPhoto(sport: string) {
  const key = sport.trim().toLowerCase().replace(/[ _]+/g, "-");
  if (sportPhotos.has(key)) return `/images/sports/photography/${key}.webp`;
  if (["track", "track-and-field", "track-&-field"].includes(key)) return "/squad-pages/editorial/track.webp";
  return "/images/embed/grass-background.webp";
}

export function TeamInvitationHero({name,sport = "",fallback = "Team invitation"}: {name?:string;sport?:string;fallback?:string}) {
  return (
        <section className={styles.hero}>
          <img className={styles.photo} src={invitationPhoto(sport)} alt="" />
          <div className={styles.shade} />
          <BrandLogo variant="dark-background" className={styles.brand} />
          <div className={styles.identity}>
            {sport && <p className={styles.sport}>{sport}</p>}
            <h1>{name ? <><span>Welcome to</span>{name}</> : fallback}</h1>
          </div>
        </section>
  );
}
