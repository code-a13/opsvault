package com.opsvault.issue;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface QueryRepository extends JpaRepository<QueryEntity, Long> {
    List<QueryEntity> findByIssueIdOrderByDisplayOrderAscIdAsc(Long issueId);
    List<QueryEntity> findByModuleIdOrderByUpdatedAtDescIdDesc(Long moduleId);

    @Query("""
           SELECT q FROM QueryEntity q JOIN FETCH q.module LEFT JOIN FETCH q.issue
           WHERE LOWER(q.title) LIKE LOWER(CONCAT('%', :kw, '%'))
              OR LOWER(q.sqlText) LIKE LOWER(CONCAT('%', :kw, '%'))
           ORDER BY q.updatedAt DESC
           """)
    List<QueryEntity> searchAllModules(@Param("kw") String kw);
}