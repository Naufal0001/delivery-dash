package com.nganu.delivery_dash.repository;

import com.nganu.delivery_dash.entity.SensorLog;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface SensorLogRepository extends JpaRepository<SensorLog, Long> {

    /** Ringkasan statistik satu sesi, dihitung oleh database (tidak memuat semua baris ke memori). */
    interface SensorStats {
        Double getAvgBpm();
        Integer getMaxBpm();
        Double getAvgRpm();
        Double getMaxRpm();
        Double getAvgWeightKg();
        Double getMaxWeightKg();
        LocalDateTime getRecordedAt();
        long getTotalPoints();
    }

    record RpmSample(Long id, LocalDateTime time, Double rpm, Integer bpm, Boolean rpmUnavailable) {
        public RpmSample(Long id, LocalDateTime time, Double rpm) { this(id, time, rpm, null, null); }
    }

    @Query("""
            select new com.nganu.delivery_dash.repository.SensorLogRepository$RpmSample(l.logId, l.recordedAt, l.rpm, coalesce(l.lastBpm, l.bpm), l.rpmUnavailable)
            from SensorLog l where l.session.sessionId = :sessionId and (l.rpm >= 0 or l.rpmUnavailable = true or l.bpm is not null or l.lastBpm is not null)
              and l.logId > :afterId order by l.logId
            """)
    List<RpmSample> activitySamples(@Param("sessionId") Long sessionId, @Param("afterId") long afterId,
                               Pageable page);

    // Seluruh log sensor milik satu sesi, urut waktu (untuk grafik)
    List<SensorLog> findBySession_SessionIdOrderByRecordedAtAsc(Long sessionId);

    @Query("""
            select avg(l.bpm) as avgBpm, max(l.bpm) as maxBpm,
                   avg(l.rpm) as avgRpm, max(l.rpm) as maxRpm,
                   avg(l.weightKg) as avgWeightKg, max(l.weightKg) as maxWeightKg,
                   max(l.recordedAt) as recordedAt, count(l) as totalPoints
            from SensorLog l where l.session.sessionId = :sessionId
            """)
    SensorStats statsForSession(@Param("sessionId") Long sessionId);

    // Waktu pembacaan valid terakhir (kosong jika belum pernah ada)
    @Query("select max(l.recordedAt) from SensorLog l where l.session.sessionId = :sessionId and (l.bpm > 0 or l.rpm > 0)")
    Optional<LocalDateTime> findLastActivityAt(@Param("sessionId") Long sessionId);

    @Query("""
            select l from SensorLog l
            left join fetch l.user u
            left join fetch l.session s
            left join fetch s.user su
            where l.recordedAt >= :since
              and (:userId is null or u.userId = :userId or su.userId = :userId)
              and (:dataSource is null or l.dataSource = :dataSource)
            order by l.recordedAt asc, l.logId asc
            """)
    List<SensorLog> findForPeriod(@Param("since") LocalDateTime since,
                                  @Param("userId") Long userId,
                                  @Param("dataSource") String dataSource);

    @EntityGraph(attributePaths = {"user", "session", "session.user"})
    @Query("""
            select l from SensorLog l
            left join l.user u
            left join l.session s
            left join s.user su
            where (:userId is null or u.userId = :userId or su.userId = :userId)
            order by l.recordedAt desc, l.logId desc
            """)
    List<SensorLog> findRecentScoped(@Param("userId") Long userId,
                                     Pageable pageable);

    @Query("""
            select min(l.recordedAt) from SensorLog l
            left join l.user u
            left join l.session s
            left join s.user su
            where (:userId is null or u.userId = :userId or su.userId = :userId)
              and (:dataSource is null or l.dataSource = :dataSource)
            """)
    Optional<LocalDateTime> findEarliestRecordedAt(@Param("userId") Long userId,
                                                     @Param("dataSource") String dataSource);

    @Query("""
            select count(l) > 0 from SensorLog l
            where l.deviceId = :deviceId
              and l.recordedAt = :recordedAt
              and (
                (:sensorType = 'bpm' and l.bpm is not null) or
                (:sensorType = 'rpm' and l.rpm is not null) or
                (:sensorType = 'weight' and l.weightKg is not null)
              )
            """)
    boolean existsDuplicate(@Param("deviceId") String deviceId,
                            @Param("recordedAt") LocalDateTime recordedAt,
                            @Param("sensorType") String sensorType);

    @Transactional
    long deleteByRecordedAtBefore(LocalDateTime cutoff);
}
