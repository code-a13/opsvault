package com.opsvault.issue;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface NoteRepository extends JpaRepository<NoteEntity, Long> {
    List<NoteEntity> findByIssueIdOrderByPinnedDescDisplayOrderAscIdAsc(Long issueId);

    @Query("""
           SELECT n FROM NoteEntity n JOIN FETCH n.module LEFT JOIN FETCH n.issue
           WHERE LOWER(n.content) LIKE LOWER(CONCAT('%', :kw, '%'))
              OR LOWER(COALESCE(n.title, '')) LIKE LOWER(CONCAT('%', :kw, '%'))
           ORDER BY n.updatedAt DESC
           """)
    List<NoteEntity> searchAllModules(@Param("kw") String kw);
}