package com.nganu.delivery_dash.repository;

import com.nganu.delivery_dash.entity.Session;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface SessionRepository extends JpaRepository<Session, Long> {

    Optional<Session> findFirstByStatusOrderByStartTimeDesc(String status);

    // Sesi aktif beserta user-nya (join fetch: user bisa dibaca di luar transaksi), terbaru dulu
    @Query("select s from Session s join fetch s.user where s.status = 'active' order by s.startTime desc")
    List<Session> findActiveWithUser();

    // Kunci baris sesi saat diakhiri, supaya web & Unity tidak menutup sesi yang sama bersamaan
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from Session s join fetch s.user where s.sessionId = :id")
    Optional<Session> findByIdForUpdate(@Param("id") Long id);

    // Sesi beserta user-nya (join fetch: user bisa dibaca di luar transaksi)
    @Query("select s from Session s join fetch s.user where s.sessionId = :id")
    Optional<Session> findByIdWithUser(@Param("id") Long id);

    @EntityGraph(attributePaths = "user")
    Optional<Session> findFirstByUser_UserIdAndStatusOrderByStartTimeDesc(Long userId, String status);

    // Riwayat milik satu user (terbaru dulu)
    @EntityGraph(attributePaths = "user")
    List<Session> findByUser_UserIdAndStatusNotOrderByStartTimeDesc(Long userId, String status, Pageable pageable);

    // Untuk dashboard admin
    @EntityGraph(attributePaths = "user")
    List<Session> findAllByOrderByStartTimeDesc(Pageable pageable);

    long countByStatus(String status);

    /** Jumlah seluruh sesi milik satu user (dipakai sebelum admin menghapus akun). */
    long countByUser_UserId(Long userId);
}
